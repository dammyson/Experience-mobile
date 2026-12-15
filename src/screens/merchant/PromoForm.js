import React, {useState} from 'react';
import {View, Text, Switch, StyleSheet} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {showMessage} from 'react-native-flash-message';
import FormLayout from '../../components/layout/FormLayout';
import {AppInput, ChipGroup, InlineField, PrimaryButton, TextArea} from '../../components/ui';
import {merchantAPI} from '../../services/api';
import {useMerchantId, isPromoActive, PROMO_ACTIVE, PROMO_INACTIVE} from '../../utilities/merchantData';
import {START_OPTIONS, DURATION_OPTIONS, buildSchedule, formatRun, runDays} from '../../utilities/promoSchedule';
import {colors, type, radii} from '../../theme/tokens';

/**
 * Create or edit a promotion. Params: {promo?}
 * The API needs a start and an end date, and only one promotion can be active
 * at a time (it answers with a message naming the one already running).
 * Not in the design files; built from the shared form components.
 */
const PromoForm = () => {
  const navigation = useNavigation();
  const merchantId = useMerchantId();
  const promo = useRoute().params?.promo;
  const hasSchedule = !!(promo?.starts_at && promo?.ends_at);
  const currentDays = runDays(promo);

  const [title, setTitle] = useState(promo?.title || promo?.name || '');
  const [description, setDescription] = useState(promo?.description || '');
  const [active, setActive] = useState(promo ? isPromoActive(promo) : true);
  const [start, setStart] = useState(hasSchedule ? 'keep' : 'now');
  const initialDays = currentDays ?? 14;
  const [days, setDays] = useState(DURATION_OPTIONS.includes(initialDays) ? initialDays : 'custom');
  const [customDays, setCustomDays] = useState(DURATION_OPTIONS.includes(initialDays) ? '' : String(initialDays));
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const length = days === 'custom' ? Number(customDays) || 0 : days;
  const schedule = buildSchedule({start, days: length, current: promo?.starts_at});
  const scheduleChanged =
    !hasSchedule || start !== 'keep' || (currentDays != null && length !== currentDays);
  const valid = !!title.trim() && !!schedule;

  const startOptions = hasSchedule ? [{id: 'keep', label: 'As set'}, ...START_OPTIONS] : START_OPTIONS;

  const handleSave = async () => {
    setError('');
    setFieldErrors({});
    const body = {
      title: title.trim(),
      description: description.trim(),
      status: active ? PROMO_ACTIVE : PROMO_INACTIVE,
      // Only send dates that changed, so editing the text doesn't move the run.
      ...(scheduleChanged ? {starts_at: schedule.startsAt.toISOString(), ends_at: schedule.endsAt.toISOString()} : {}),
    };
    try {
      if (promo) {
        await merchantAPI.updatePromo(merchantId, promo.id, body);
      } else {
        await merchantAPI.createPromo(merchantId, body);
      }
      showMessage({message: promo ? 'Promotion updated' : 'Promotion created', type: 'success'});
      navigation.goBack();
    } catch (err) {
      setFieldErrors(err.fieldErrors || {});
      setError(err.message || "The promotion couldn't be saved.");
    }
  };

  return (
    <FormLayout
      title={promo ? 'Edit promotion' : 'New promotion'}
      onBack={() => navigation.goBack()}
      contentStyle={styles.content}
      footer={
        <>
          {!!error && (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
          <PrimaryButton title={promo ? 'Save changes' : 'Create promotion'} onPress={handleSave} disabled={!valid} />
        </>
      }>
      <AppInput
        label="Title"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Double points weekend"
        maxLength={60}
        error={fieldErrors.title}
      />
      <TextArea
        label="Short description"
        value={description}
        onChangeText={setDescription}
        placeholder="e.g. Earn 2× on every order, Sat–Sun"
        maxLength={140}
      />

      <View style={styles.group}>
        <Text style={styles.label}>Starts</Text>
        <ChipGroup options={startOptions} value={start} onChange={setStart} accessibilityLabel="Starts" />
        {!!fieldErrors.starts_at && <Text style={styles.fieldError}>{fieldErrors.starts_at}</Text>}
      </View>

      <View style={styles.group}>
        <Text style={styles.label}>Runs for</Text>
        <ChipGroup
          options={[
            ...DURATION_OPTIONS.map(d => ({id: d, label: `${d} days`})),
            {id: 'custom', label: 'Other'},
          ]}
          value={days}
          onChange={setDays}
          accessibilityLabel="Runs for"
        />
        {days === 'custom' && (
          <InlineField
            label="Days:"
            labelWidth={64}
            value={customDays}
            onChangeText={text => setCustomDays(text.replace(/\D/g, '').slice(0, 3))}
            placeholder="e.g. 21"
            keyboardType="number-pad"
            error={customDays && !(Number(customDays) >= 1) ? 'At least 1 day' : undefined}
          />
        )}
        {!!fieldErrors.ends_at && <Text style={styles.fieldError}>{fieldErrors.ends_at}</Text>}
        {!!schedule && (
          <Text style={styles.summary}>Runs {formatRun(schedule.startsAt, schedule.endsAt)}</Text>
        )}
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={styles.switchTitle}>Active</Text>
          <Text style={styles.switchSub}>
            Active promotions show on Explore. Only one can be active at a time.
          </Text>
        </View>
        <Switch
          value={active}
          onValueChange={setActive}
          trackColor={{false: colors.surfaceRaised, true: colors.primary}}
          thumbColor={colors.white}
          ios_backgroundColor={colors.surfaceRaised}
          accessibilityLabel="Active"
        />
      </View>
    </FormLayout>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: 16,
  },
  group: {
    gap: 8,
  },
  label: {
    ...type.label,
    color: colors.textSecondary,
  },
  summary: {
    ...type.caption,
    color: colors.textMuted,
  },
  fieldError: {
    ...type.caption,
    color: colors.danger,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radii.input,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderCard,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    ...type.bodyStrong,
    color: colors.text,
  },
  switchSub: {
    ...type.caption,
    color: colors.textMuted,
  },
  error: {
    ...type.captionStrong,
    fontSize: 12,
    color: colors.danger,
    textAlign: 'center',
  },
});

export default PromoForm;
