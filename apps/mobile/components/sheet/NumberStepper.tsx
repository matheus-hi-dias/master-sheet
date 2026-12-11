import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { colors } from '@/lib/colors';

interface NumberStepperProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}

export function NumberStepper({
  value,
  min,
  max,
  step = 1,
  onChange,
}: NumberStepperProps) {
  const safeStep = Math.abs(step) || 1;

  const clamped = (next: number) => {
    if (min !== undefined && next < min) return min;
    if (max !== undefined && next > max) return max;
    return next;
  };

  const roundToStep = (next: number) => {
    const base = min ?? 0;
    return Math.round((next - base) / safeStep) * safeStep + base;
  };

  const current = clamped(roundToStep(Number.isFinite(value) ? value : 0));

  const handleDelta = (delta: number) => {
    onChange(clamped(roundToStep(current + delta)));
  };

  const canDec = min === undefined || current > min;
  const canInc = max === undefined || current < max;

  return (
    <View className="flex-row items-center justify-between bg-bg-panel border border-border rounded-card overflow-hidden">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Diminuir"
        accessibilityState={{ disabled: !canDec }}
        onPress={() => handleDelta(-safeStep)}
        disabled={!canDec}
        className="w-12 h-11 items-center justify-center active:bg-gold/10 disabled:opacity-30"
        hitSlop={4}
      >
        <Minus size={16} color={colors.gold} />
      </Pressable>

      <Text className="font-display font-bold text-lg text-gold tabular-nums">
        {current}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Aumentar"
        accessibilityState={{ disabled: !canInc }}
        onPress={() => handleDelta(safeStep)}
        disabled={!canInc}
        className="w-12 h-11 items-center justify-center active:bg-gold/10 disabled:opacity-30"
        hitSlop={4}
      >
        <Plus size={16} color={colors.gold} />
      </Pressable>
    </View>
  );
}
