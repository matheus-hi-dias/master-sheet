import { Children, type ReactNode } from 'react';
import { Pressable, Text } from 'react-native';

import { joinClasses } from '../shared/cn';
import type { TagProps } from './types';

const filterBase = 'flex-row items-center rounded-full border px-3 py-1';

const filterActive = 'bg-gold border-gold';

const filterInactive = 'bg-transparent border-border';

const filterTextBase = 'text-[11px] font-bold uppercase tracking-[0.08em]';

const filterTextActive = 'text-on-gold';

const filterTextInactive = 'text-text-muted';

const displayBase =
  'flex-row items-center bg-bg-panel border border-border rounded px-2 py-0.5';

const displayText = 'text-[9px] text-gold uppercase tracking-wider font-bold';

function renderTagChildren(
  children: ReactNode,
  textClassName: string,
): ReactNode {
  const nodes = Children.toArray(children);
  if (nodes.length === 0) return null;

  const allPrimitiveText = nodes.every(
    (node) => typeof node === 'string' || typeof node === 'number',
  );
  if (allPrimitiveText) {
    return <Text className={textClassName}>{children}</Text>;
  }

  return nodes.map((node, index) =>
    typeof node === 'string' || typeof node === 'number' ? (
      <Text key={`text-${index}`} className={textClassName}>
        {node}
      </Text>
    ) : (
      node
    ),
  );
}

export function Tag({
  active = false,
  variant = 'filter',
  className,
  children,
  disabled,
  onPress,
  onClick,
  accessibilityLabel,
  testID,
}: TagProps) {
  const isDisplay = variant === 'display';
  const isInteractive = !isDisplay && Boolean(onPress ?? onClick);
  const textClassName = isDisplay
    ? displayText
    : joinClasses(
        filterTextBase,
        active ? filterTextActive : filterTextInactive,
      );

  return (
    <Pressable
      onPress={isDisplay ? undefined : (onPress ?? onClick)}
      disabled={isDisplay ? undefined : disabled}
      accessibilityRole={isInteractive ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={isDisplay ? undefined : { selected: active }}
      testID={testID}
      className={joinClasses(
        isDisplay
          ? displayBase
          : joinClasses(filterBase, active ? filterActive : filterInactive),
        className,
      )}
    >
      {renderTagChildren(children, textClassName)}
    </Pressable>
  );
}
