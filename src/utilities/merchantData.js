// Readers for merchant API responses. Programs, balances, activities and
// lookups follow what the existing screens used; giveaway, promo, verification
// and Safe Haven shapes aren't documented in the repo, so those readers accept
// the likely variants.

import {useSelector} from 'react-redux';
import {toList} from './customerData';
import {formatNaira, formatNumber, formatPts, formatActivityDate} from './format';
import {formatType, isActivityCredit} from './merchantActivity';
import {colors} from '../theme/tokens';

export const useMerchantId = () => useSelector(state => state.auth.user?.merchant_ids?.[0]);

const num = value => (value == null || value === '' ? null : Number(value));

// ── Programs ───────────────────────────────────────────────────────────────

export const readPrograms = data => toList(data, 'programs');

export const isPrepaid = program => String(program?.billing_type).toUpperCase() === 'PREPAID';

export const isOpen = program => {
  const status = String(program?.status || 'ACTIVE').toUpperCase();
  return !['CLOSED', 'SETTLED', 'ENDED'].includes(status);
};

// "1 pt per ₦1 · ₦0.50 per pt · up to 50% of a purchase"
export const programRule = program => {
  const earn = num(program?.points_per_currency_unit);
  const value = num(program?.point_value);
  const cap = num(program?.maximum_redemption_percentage);
  return [
    earn != null && `${formatNumber(earn)} pt${earn === 1 ? '' : 's'} per ₦1`,
    value != null && `${formatNaira(value)} per pt`,
    cap != null && (cap >= 100 ? 'pay in full' : `up to ${cap}% of a purchase`),
  ]
    .filter(Boolean)
    .join(' · ');
};

/**
 * Funding figures from GET …/programs/{id}/balance:
 * {funded, used, left, due, pct, settlement}
 */
export const readBalance = balance => {
  const funded = num(balance?.funding_amount);
  const used = num(balance?.funded_amount_used);
  const left = funded != null ? funded - (used || 0) : null;
  return {
    funded,
    used,
    left,
    due: num(balance?.amount_due),
    pointsAwarded: num(balance?.points_awarded ?? balance?.total_points_awarded),
    pct: funded ? Math.max(0, Math.min(1, left / funded)) : null,
    settlement: String(balance?.settlement_status || '').toUpperCase(),
  };
};

// Tag text + colours for a program card
export const programTag = (program, balance) => {
  const prepaid = isPrepaid(program);
  if (!isOpen(program)) {
    const b = readBalance(balance);
    const pending = (b.due ?? 0) > 0 || ['PENDING', 'UNPAID', 'PAYMENT_PENDING'].includes(b.settlement);
    return pending
      ? {label: 'Closed · payment pending', fg: colors.pending, bg: colors.pendingBg, frame: '#4A3A1C', pending}
      : {label: 'Closed', fg: colors.textSecondary, bg: colors.borderCard, frame: colors.borderCard, pending};
  }
  return prepaid
    ? {label: 'Prepaid', fg: colors.successText, bg: colors.successBg, frame: colors.borderCard}
    : {label: 'Postpaid · open', fg: colors.points, bg: 'rgba(165,149,255,0.16)', frame: colors.borderCard};
};

// ── Customers ──────────────────────────────────────────────────────────────

// GET /merchant/customers/lookup → {customer, programs, spendable_here}. spendable_here is every
// point the customer can spend at this business, including other merchants' programs that list it.
export const readLookupCustomer = data => {
  const customer = data?.customer ?? data;
  if (!customer?.id) {
    return null;
  }
  return data?.spendable_here ? {...customer, spendable_here: data.spendable_here} : customer;
};

/** {points, value} the customer can spend here, or null when the lookup didn't say. */
export const readSpendableHere = customer => {
  const s = customer?.spendable_here;
  if (!s || s.points == null) {
    return null;
  }
  return {points: Number(s.points) || 0, value: s.estimated_value != null ? Number(s.estimated_value) : null};
};

export const customerName = customer =>
  [customer?.first_name, customer?.last_name].filter(Boolean).join(' ').trim() || customer?.name || 'Customer';

export const maskEmail = email => {
  if (!email || !email.includes('@')) {
    return email || '';
  }
  const [local, domain] = email.split('@');
  return `${local.slice(0, Math.min(5, Math.max(1, local.length - 1)))}•••@${domain}`;
};

export const maskPhone = phone => {
  const digits = String(phone || '').replace(/\s/g, '');
  if (digits.length < 8) {
    return phone || '';
  }
  return `${digits.slice(0, digits.length - 7)} ••• ${digits.slice(-4)}`;
};

// A lookup failure that means "no match" rather than an outage
export const isNoMatch = error => /not found|no customer|does not exist|no match|404/i.test(error?.message ?? error ?? '');

export const IDENTIFIERS = [
  {id: 'email', label: 'Email', short: 'email', icon: 'mail', placeholder: 'name@example.com', keyboardType: 'email-address', lookupKey: 'email', awardKey: 'email'},
  {id: 'phone', label: 'Phone number', short: 'phone number', icon: 'phone', placeholder: '+234…', keyboardType: 'phone-pad', lookupKey: 'phoneNumber', awardKey: 'phone_number'},
  {id: 'customerId', label: 'Customer ID', short: 'customer ID', icon: 'idCard', placeholder: 'Arena customer ID', keyboardType: 'default', lookupKey: 'customerId', awardKey: 'customer_id'},
  // Member ID (the merchant's own loyalty card no.) is not used for now
  // {id: 'memberId', label: 'Your member ID', short: 'member ID', icon: 'ticket', placeholder: 'e.g. loyalty card no.', keyboardType: 'default', lookupKey: 'merchantCustomerId', awardKey: 'merchant_customer_id'},
];

// ── Activity ───────────────────────────────────────────────────────────────

const isReversal = activity => /REVERS/i.test(activity?.type || activity?.description || '');
const isAward = activity => activity?.activity_type !== 'WALLET' && /AWARD/i.test(activity?.type || '') && !isReversal(activity);

export const ledgerEntryId = activity => activity?.ledger_entry_id ?? activity?.ledger_id ?? null;

// Row props for ActivityRow (card variant)
export const activityRow = activity => {
  const wallet = activity.activity_type === 'WALLET';
  const credit = isActivityCredit(activity);
  const time = formatActivityDate(activity.created_at).replace(/^Today, /, '');
  if (wallet) {
    const amount = Number(activity.amount) || 0;
    return {
      icon: credit ? 'receive' : 'send',
      iconColor: credit ? colors.successText : '#D9D9E3',
      iconBg: credit ? colors.successBg : colors.borderCard,
      title: activity.description || formatType(activity.type) || 'Wallet',
      subtitle: [formatType(activity.type), time].filter(Boolean).join(' · '),
      amount: formatNaira(credit ? amount : -amount, {signed: true, currency: activity.currency}),
      amountColor: credit ? colors.successText : colors.text,
    };
  }
  const reversal = isReversal(activity);
  const name = activity.customer_name || 'Customer';
  return {
    icon: reversal ? 'reverse' : 'star',
    iconColor: reversal ? colors.danger : colors.points,
    iconBg: reversal ? colors.dangerBg : 'rgba(165,149,255,0.16)',
    title: `${reversal ? 'Reversal' : formatType(activity.type) || 'Points'} · ${name}`,
    subtitle: [activity.program_name, time].filter(Boolean).join(' · '),
    amount: formatPts(activity.points_delta, {signed: true}),
    amountColor: reversal || !credit ? colors.danger : colors.points,
    reversible: isAward(activity) && credit && !!ledgerEntryId(activity) && !!activity.program_id,
  };
};

// "Today" / "Yesterday" / "16 Oct"
export const dayLabel = value => {
  const label = formatActivityDate(value);
  return label.startsWith('Today') ? 'Today' : label || 'Earlier';
};

// ── Giveaways & promos ─────────────────────────────────────────────────────

const CLOSED_GIVEAWAY_STATUSES = [
  'CLOSED',
  'ENDED',
  'INACTIVE',
  'EXHAUSTED',
  'EXPIRED',
  'CANCELLED',
  'CANCELED',
  'COMPLETED',
];

// The API's giveaway responses are undocumented, so accept any of the usual
// ways a closed giveaway is marked, not just `status`
const isGiveawayActive = g => {
  if (g.is_active === false || g.active === false || g.is_closed === true || g.closed_at) {
    return false;
  }
  return !CLOSED_GIVEAWAY_STATUSES.includes(String(g.status || 'ACTIVE').toUpperCase());
};

export const readGiveaway = data => {
  const g = data?.giveaway ?? data ?? {};
  const maxClaims = num(g.max_beneficiaries ?? g.max_claims ?? g.maximum_claims ?? g.limit);
  const claims = num(g.beneficiaries_count ?? g.claims_count ?? g.claimed_count ?? g.total_claims ?? g.claims) ?? 0;
  const perClaim = num(g.points_per_customer ?? g.points_per_claim ?? g.points);
  return {
    id: g.id ?? g.giveaway_id,
    name: g.name || g.title || 'Giveaway',
    code: g.code ?? g.giveaway_code ?? '',
    perClaim,
    maxClaims,
    claims,
    pointsGiven: num(g.points_given ?? g.total_points_given) ?? (perClaim != null ? perClaim * claims : null),
    spotsLeft: maxClaims != null ? Math.max(0, maxClaims - claims) : null,
    active: isGiveawayActive(g),
    expiry: g.expires_at ?? null,
  };
};

export const readGiveaways = data => toList(data, 'giveaways').map(g => ({...readGiveaway(g), raw: g}));

export const readPromos = data => toList(data, 'promos');

// TODO: only ACTIVE is documented (README gap 7); INACTIVE is assumed for paused promos
export const PROMO_ACTIVE = 'ACTIVE';
export const PROMO_INACTIVE = 'INACTIVE';
export const isPromoActive = promo => String(promo?.status || PROMO_ACTIVE).toUpperCase() === PROMO_ACTIVE;

// ── Business ───────────────────────────────────────────────────────────────

// GET /merchant/profile: verified means merchant.company_verified plus a
// latest_verified_company_record
export const isCompanyVerified = profile =>
  profile?.merchant?.company_verified === true && profile?.latest_verified_company_record != null;

// The wallet is created alongside the Safe Haven bank account
export const hasMerchantWallet = profile =>
  !!profile?.latest_active_bank_account?.wallet_id ||
  (profile?.bank_accounts ?? []).some(account => account?.wallet_id);

// The active Safe Haven account from GET /merchant/profile, or null
export const readMerchantBankAccount = profile => {
  const account =
    profile?.latest_active_bank_account ??
    (profile?.bank_accounts ?? []).find(a => a?.is_active) ??
    null;
  if (!account?.account_number) {
    return null;
  }
  return {
    bank: account.bank_name || 'Safe Haven MFB',
    name: account.account_name || null,
    number: String(account.account_number),
    currency: account.currency || 'NGN',
    status: account.status || (account.is_active ? 'Active' : 'Inactive'),
    active: account.is_active !== false,
  };
};

export const readMerchantProfile = data => {
  const merchant = data?.merchant ?? data ?? {};
  const verification = merchant.verification ?? data?.verification ?? {};
  const status = String(
    verification.status ?? merchant.verification_status ?? merchant.kyb_status ?? '',
  ).toUpperCase();
  return {
    name: merchant.name || 'Your business',
    verified:
      isCompanyVerified(data) ||
      merchant.is_verified === true ||
      merchant.verified === true ||
      ['VERIFIED', 'APPROVED', 'SUCCESS', 'COMPLETED'].includes(status),
    registrationType: merchant.company_registration_type ?? null,
    registrationNumber:
      merchant.company_registration_number ?? verification.registration_number ?? merchant.registration_number ?? null,
    companyName: verification.company_name ?? merchant.company_name ?? null,
  };
};
