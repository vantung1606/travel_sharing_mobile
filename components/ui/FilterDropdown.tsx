import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';

import { Text } from '@/components/Themed';
import { DS_COLOR, DS_TYPE } from '@/constants/DesignSystem';

export interface FilterDropdownOption {
  value: string;
  label: string;
  hint?: string;
}

interface FilterDropdownProps {
  label: string;
  badge?: string;
  value: string;
  options: FilterDropdownOption[];
  onChange: (value: string) => void;
  defaultValue?: string;
  icon?: string;
}

export function FilterDropdown({
  label,
  badge,
  value,
  options,
  onChange,
  defaultValue,
  icon = 'sliders',
}: FilterDropdownProps) {
  const [open, setOpen] = useState(false);

  const selected = options.find((opt) => opt.value === value) || options[0];
  const isFiltered = defaultValue !== undefined ? value !== defaultValue : false;

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <View style={styles.labelLeft}>
          <FontAwesome name={icon as any} size={12} color={DS_COLOR.accent} />
          <Text style={styles.label}>{label}</Text>
        </View>
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setOpen((prev) => !prev)}
        style={[
          styles.trigger,
          isFiltered && styles.triggerActive,
          open && styles.triggerOpen,
        ]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text
          style={[styles.triggerText, isFiltered && styles.triggerTextActive]}
          numberOfLines={1}
        >
          {selected?.label || 'Chọn...'}
        </Text>
        <FontAwesome
          name={open ? 'chevron-up' : 'chevron-down'}
          size={12}
          color={open || isFiltered ? DS_COLOR.accent : DS_COLOR.inkMuted}
        />
      </TouchableOpacity>

      {open ? (
        <View style={styles.menu}>
          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            style={styles.menuScroll}
            contentContainerStyle={styles.menuContent}
          >
            {options.map((opt, idx) => {
              const active = opt.value === value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  activeOpacity={0.8}
                  onPress={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  style={[
                    styles.optionRow,
                    idx > 0 && styles.optionDivider,
                    active && styles.optionRowActive,
                  ]}
                >
                  <View style={styles.optionTextWrap}>
                    <Text
                      style={[
                        styles.optionLabel,
                        active && styles.optionLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {opt.label}
                    </Text>
                    {opt.hint ? (
                      <Text style={styles.optionHint} numberOfLines={1}>
                        {opt.hint}
                      </Text>
                    ) : null}
                  </View>
                  {active ? (
                    <View style={styles.checkBadge}>
                      <FontAwesome name="check" size={10} color="#FFFFFF" />
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 14,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  labelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontSize: DS_TYPE.meta,
    fontWeight: '700',
    color: DS_COLOR.ink,
  },
  badge: {
    backgroundColor: DS_COLOR.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: DS_COLOR.accent,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FAF6EE',
    borderWidth: 1,
    borderColor: 'rgba(30, 26, 21, 0.12)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  triggerActive: {
    backgroundColor: '#FFF7F2',
    borderColor: 'rgba(176, 82, 47, 0.45)',
  },
  triggerOpen: {
    borderColor: DS_COLOR.accent,
    backgroundColor: '#FFFDF8',
  },
  triggerText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: DS_COLOR.ink,
  },
  triggerTextActive: {
    color: DS_COLOR.accent,
    fontWeight: '700',
  },
  menu: {
    marginTop: 6,
    backgroundColor: '#FFFDF8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(30, 26, 21, 0.14)',
    shadowColor: '#1E1A15',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    overflow: 'hidden',
  },
  menuScroll: {
    maxHeight: 216,
  },
  menuContent: {
    padding: 4,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 9,
    gap: 10,
  },
  optionDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(30, 26, 21, 0.06)',
  },
  optionRowActive: {
    backgroundColor: '#FFF3EC',
  },
  optionTextWrap: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: DS_COLOR.inkSecondary,
  },
  optionLabelActive: {
    color: DS_COLOR.accent,
    fontWeight: '700',
  },
  optionHint: {
    fontSize: 11,
    color: DS_COLOR.inkMuted,
    marginTop: 1,
  },
  checkBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: DS_COLOR.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

