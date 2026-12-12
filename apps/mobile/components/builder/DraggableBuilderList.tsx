import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { GripVertical } from 'lucide-react-native';
import { colors } from '@/lib/colors';

const DEFAULT_ITEM_HEIGHT = 64;
const DEFAULT_ROW_GAP = 8;

/**
 * Computes the destination array index for a dragged item given its vertical
 * translation and measured row heights.
 */
export function computeDragTargetIndex(
  fromIndex: number,
  translationY: number,
  itemHeights: readonly number[],
  gap = DEFAULT_ROW_GAP,
  count = itemHeights.length,
): number {
  if (count <= 1 || fromIndex < 0 || fromIndex >= count) {
    return fromIndex;
  }

  const heightAt = (index: number) =>
    itemHeights[index] && itemHeights[index] > 0
      ? itemHeights[index]
      : DEFAULT_ITEM_HEIGHT;

  let offset = 0;
  const centers: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const h = heightAt(i);
    centers.push(offset + h / 2);
    offset += h + gap;
  }

  const draggedCenter = centers[fromIndex] + translationY;
  let targetIndex = fromIndex;
  let closestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < count; i += 1) {
    const distance = Math.abs(draggedCenter - centers[i]);
    if (distance < closestDistance) {
      closestDistance = distance;
      targetIndex = i;
    }
  }

  return targetIndex;
}

interface DraggableBuilderItemContext {
  index: number;
  isFirst: boolean;
  isLast: boolean;
  isDragging: boolean;
  dragHandle: React.ReactNode;
}

interface DraggableBuilderListProps<T> {
  items: readonly T[];
  keyExtractor: (item: T) => string;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
  testIdPrefix?: string;
  renderItem: (
    item: T,
    context: DraggableBuilderItemContext,
  ) => React.ReactNode;
}

export function DraggableBuilderList<T>({
  items,
  keyExtractor,
  onReorder,
  onDragStateChange,
  testIdPrefix = 'drag-handle',
  renderItem,
}: DraggableBuilderListProps<T>) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [translationY, setTranslationY] = useState(0);
  const heightsRef = useRef<number[]>([]);
  const activeIndexRef = useRef<number | null>(null);
  const targetIndexRef = useRef<number | null>(null);
  const countRef = useRef(items.length);
  countRef.current = items.length;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;
  const onDragStateChangeRef = useRef(onDragStateChange);
  onDragStateChangeRef.current = onDragStateChange;

  const count = items.length;

  const handleItemLayout = useCallback(
    (index: number) => (event: LayoutChangeEvent) => {
      heightsRef.current[index] = event.nativeEvent.layout.height;
    },
    [],
  );

  const resetDrag = useCallback(() => {
    activeIndexRef.current = null;
    targetIndexRef.current = null;
    setActiveIndex(null);
    setTargetIndex(null);
    setTranslationY(0);
    onDragStateChangeRef.current?.(false);
  }, []);

  const gestures = useMemo(
    () =>
      Array.from({ length: count }, (_, index) =>
        Gesture.Pan()
          .runOnJS(true)
          .withTestId(`${testIdPrefix}-${index}`)
          .minDistance(4)
          .onStart(() => {
            if (countRef.current <= 1) return;
            activeIndexRef.current = index;
            targetIndexRef.current = index;
            setActiveIndex(index);
            setTargetIndex(index);
            setTranslationY(0);
            onDragStateChangeRef.current?.(true);
          })
          .onUpdate((event) => {
            const from = activeIndexRef.current;
            if (from === null) return;
            const nextTarget = computeDragTargetIndex(
              from,
              event.translationY,
              heightsRef.current,
              DEFAULT_ROW_GAP,
              countRef.current,
            );
            targetIndexRef.current = nextTarget;
            setTargetIndex(nextTarget);
            setTranslationY(event.translationY);
          })
          .onEnd((event) => {
            const from = activeIndexRef.current;
            const to =
              from === null
                ? null
                : computeDragTargetIndex(
                    from,
                    event.translationY,
                    heightsRef.current,
                    DEFAULT_ROW_GAP,
                    countRef.current,
                  );
            if (from !== null && to !== null && from !== to) {
              onReorderRef.current(from, to);
            }
            resetDrag();
          })
          .onFinalize(() => {
            if (activeIndexRef.current !== null) {
              resetDrag();
            }
          }),
      ),
    [count, resetDrag, testIdPrefix],
  );

  return (
    <View style={{ gap: DEFAULT_ROW_GAP }}>
      {items.map((item, index) => {
        const isDragging = activeIndex === index;
        const showDropBefore =
          activeIndex !== null &&
          targetIndex === index &&
          targetIndex < activeIndex;
        const showDropAfter =
          activeIndex !== null &&
          targetIndex === index &&
          targetIndex > activeIndex;

        const dragHandle =
          count > 1 ? (
            <GestureDetector gesture={gestures[index]}>
              <View
                accessible
                accessibilityLabel="Arrastar para reordenar"
                className="pr-2.5 py-3 -ml-1 items-center justify-center"
              >
                <GripVertical
                  size={16}
                  color={isDragging ? colors.gold : colors.textMuted}
                />
              </View>
            </GestureDetector>
          ) : null;

        return (
          <View
            key={keyExtractor(item)}
            onLayout={handleItemLayout(index)}
            style={
              isDragging
                ? {
                    transform: [{ translateY: translationY }],
                    zIndex: 20,
                    elevation: 6,
                    opacity: 0.94,
                  }
                : undefined
            }
          >
            {showDropBefore ? (
              <View className="h-0.5 rounded-full bg-gold mb-1" />
            ) : null}

            <View
              className={
                isDragging ? 'rounded-card border border-gold' : undefined
              }
            >
              {renderItem(item, {
                index,
                isFirst: index === 0,
                isLast: index === count - 1,
                isDragging,
                dragHandle,
              })}
            </View>

            {showDropAfter ? (
              <View className="h-0.5 rounded-full bg-gold mt-1" />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
