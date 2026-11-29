import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, useState, type ButtonHTMLAttributes, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { t } from '../strings/de';

export type DragHandleProps = ButtonHTMLAttributes<HTMLButtonElement>;

type Props<T extends { id: string }> = {
  items: T[];
  /** Neue Reihenfolge speichern. Die Liste zeigt sie sofort (optimistisch). */
  onReorder: (orderedIds: string[]) => Promise<void>;
  /** Element-Typ je Eintrag, z. B. 'li' oder 'article'. */
  itemAs?: ElementType;
  itemProps?: (item: T, index: number) => HTMLAttributes<HTMLElement> & Record<string, unknown>;
  children: (item: T, index: number, handle: DragHandleProps) => ReactNode;
};

/**
 * Per Drag & Drop sortierbare Liste (SPEC §5) – mit Maus über den Griff oder per Tastatur:
 * Griff fokussieren, Leertaste, Pfeiltasten, Leertaste (Escape bricht ab).
 */
export function SortableList<T extends { id: string }>({ items, onReorder, itemAs = 'div', itemProps, children }: Props<T>) {
  const [order, setOrder] = useState(() => items.map((i) => i.id));
  const key = items.map((i) => i.id).join('|');
  useEffect(() => setOrder(items.map((i) => i.id)), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const byId = new Map(items.map((i) => [i.id, i]));
  const sorted = order.map((id) => byId.get(id)).filter((i): i is T => !!i);

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const next = arrayMove(order, order.indexOf(String(active.id)), order.indexOf(String(over.id)));
    setOrder(next);
    try {
      await onReorder(next);
    } catch {
      setOrder(items.map((i) => i.id)); // zurück auf den gespeicherten Stand
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: t.sortable.instructions },
        announcements: {
          onDragStart: () => t.sortable.picked,
          onDragOver: () => t.sortable.moved,
          onDragEnd: () => t.sortable.dropped,
          onDragCancel: () => t.sortable.cancelled,
        },
      }}
    >
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        {sorted.map((item, index) => (
          <SortableItem key={item.id} id={item.id} as={itemAs} extra={itemProps?.(item, index)}>
            {(handle) => children(item, index, handle)}
          </SortableItem>
        ))}
      </SortableContext>
    </DndContext>
  );
}

function SortableItem({
  id,
  as: Tag,
  extra,
  children,
}: {
  id: string;
  as: ElementType;
  extra?: HTMLAttributes<HTMLElement>;
  children: (handle: DragHandleProps) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle: DragHandleProps & { ref: (el: HTMLElement | null) => void } = {
    ...attributes,
    ...listeners,
    ref: setActivatorNodeRef,
    type: 'button',
  };
  return (
    <Tag
      ref={setNodeRef}
      {...extra}
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Translate.toString(transform), transition, position: 'relative', zIndex: isDragging ? 2 : undefined }}
    >
      {children(handle)}
    </Tag>
  );
}

/** Griff zum Ziehen. `label` beschreibt, was verschoben wird („Frage 2 verschieben“). */
export function DragHandle({ label, ...props }: DragHandleProps & { label: string }) {
  return (
    <button className="drag-handle" aria-label={label} title={label} {...props}>
      ⠿
    </button>
  );
}
