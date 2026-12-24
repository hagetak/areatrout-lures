import { useSyncExternalStore, useCallback } from 'react';
import {
  DEFAULT_BOX_ID,
  DEFAULT_BOX_NAME,
  type LureBox,
  type LureBoxItem,
  type SharedBoxData,
} from '@/lib/box';

export const BOXES_STORAGE_KEY = 'areatrout_lure_boxes';
export const ACTIVE_BOX_STORAGE_KEY = 'areatrout_active_box_id';
const UPDATE_EVENT_NAME = 'areatrout_box_updated';

export interface LureBoxesSnapshot {
  boxes: LureBox[];
  activeBoxId: string;
  isLoaded: boolean;
}

const DEFAULT_BOX: LureBox = {
  id: DEFAULT_BOX_ID,
  name: DEFAULT_BOX_NAME,
  slugs: [],
  items: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const SERVER_SNAPSHOT: LureBoxesSnapshot = {
  boxes: [DEFAULT_BOX],
  activeBoxId: DEFAULT_BOX_ID,
  isLoaded: false,
};

let cachedSnapshot: LureBoxesSnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function loadBoxesFromStorage(storage?: Storage): LureBox[] {
  if (typeof window === 'undefined' && !storage) {
    return [DEFAULT_BOX];
  }
  const s = storage || window.localStorage;
  try {
    const raw = s.getItem(BOXES_STORAGE_KEY);
    if (!raw) {
      return [DEFAULT_BOX];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_BOX];
    }
    return parsed.map((item) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id : DEFAULT_BOX_ID,
      name: typeof item.name === 'string' && item.name.trim() ? item.name : DEFAULT_BOX_NAME,
      slugs: Array.isArray(item.slugs) ? item.slugs : [],
      items: Array.isArray(item.items) ? item.items : [],
      tag: typeof item.tag === 'string' ? item.tag : undefined,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
    }));
  } catch {
    return [DEFAULT_BOX];
  }
}

export function loadActiveBoxIdFromStorage(boxes: LureBox[], storage?: Storage): string {
  if (typeof window === 'undefined' && !storage) {
    return DEFAULT_BOX_ID;
  }
  const s = storage || window.localStorage;
  try {
    const raw = s.getItem(ACTIVE_BOX_STORAGE_KEY);
    if (raw && boxes.some((b) => b.id === raw)) {
      return raw;
    }
  } catch {
    // fallback
  }
  return boxes[0]?.id || DEFAULT_BOX_ID;
}

export function saveBoxesToStorage(boxes: LureBox[], activeBoxId: string, storage?: Storage): void {
  if (typeof window === 'undefined' && !storage) return;
  const s = storage || window.localStorage;
  try {
    s.setItem(BOXES_STORAGE_KEY, JSON.stringify(boxes));
    s.setItem(ACTIVE_BOX_STORAGE_KEY, activeBoxId);
  } catch (e) {
    console.error('Failed to save lure boxes to localStorage:', e);
  }

  cachedSnapshot = {
    boxes,
    activeBoxId,
    isLoaded: true,
  };

  notify();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(UPDATE_EVENT_NAME));
  }
}

function syncFromClientStorage(): void {
  if (typeof window === 'undefined') return;
  const boxes = loadBoxesFromStorage();
  const activeBoxId = loadActiveBoxIdFromStorage(boxes);
  cachedSnapshot = {
    boxes,
    activeBoxId,
    isLoaded: true,
  };
  notify();
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);

  if (typeof window !== 'undefined') {
    if (!cachedSnapshot.isLoaded) {
      syncFromClientStorage();
    }

    const handleUpdate = () => {
      const boxes = loadBoxesFromStorage();
      const activeBoxId = loadActiveBoxIdFromStorage(boxes);
      cachedSnapshot = { boxes, activeBoxId, isLoaded: true };
      notify();
    };

    window.addEventListener(UPDATE_EVENT_NAME, handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      listeners.delete(callback);
      window.removeEventListener(UPDATE_EVENT_NAME, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }

  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): LureBoxesSnapshot {
  return cachedSnapshot;
}

function getServerSnapshot(): LureBoxesSnapshot {
  return SERVER_SNAPSHOT;
}

export function useLureBoxes() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const activeBox =
    snapshot.boxes.find((b) => b.id === snapshot.activeBoxId) || snapshot.boxes[0] || DEFAULT_BOX;

  const setActiveBoxId = useCallback(
    (id: string) => {
      if (snapshot.boxes.some((b) => b.id === id)) {
        saveBoxesToStorage(snapshot.boxes, id);
      }
    },
    [snapshot.boxes]
  );

  const addLureToBox = useCallback(
    (slug: string, targetBoxId?: string, itemData?: { variationName?: string; color?: string }) => {
      const boxId = targetBoxId || snapshot.activeBoxId;
      const newBoxes = snapshot.boxes.map((b) => {
        if (b.id !== boxId) return b;
        const currentItems: LureBoxItem[] = b.items || b.slugs.map((s): LureBoxItem => ({ slug: s }));
        const existingItemIndex = currentItems.findIndex((it) => it.slug === slug);

        let updatedItems: LureBoxItem[];
        if (existingItemIndex >= 0) {
          updatedItems = currentItems.map((it, idx) => {
            if (idx !== existingItemIndex) return it;
            return {
              ...it,
              variationName: itemData?.variationName !== undefined ? itemData.variationName : it.variationName,
              color: itemData?.color !== undefined ? itemData.color : it.color,
            };
          });
        } else {
          updatedItems = [
            ...currentItems,
            {
              slug,
              variationName: itemData?.variationName,
              color: itemData?.color,
            },
          ];
        }

        return {
          ...b,
          slugs: Array.from(new Set(updatedItems.map((it) => it.slug))),
          items: updatedItems,
          updatedAt: new Date().toISOString(),
        };
      });
      saveBoxesToStorage(newBoxes, snapshot.activeBoxId);
    },
    [snapshot.boxes, snapshot.activeBoxId]
  );

  const removeLureFromBox = useCallback(
    (slug: string, targetBoxId?: string) => {
      const boxId = targetBoxId || snapshot.activeBoxId;
      const newBoxes = snapshot.boxes.map((b) => {
        if (b.id !== boxId) return b;
        const currentItems = b.items || b.slugs.map((s) => ({ slug: s }));
        const updatedItems = currentItems.filter((it) => it.slug !== slug);
        return {
          ...b,
          slugs: b.slugs.filter((s) => s !== slug),
          items: updatedItems,
          updatedAt: new Date().toISOString(),
        };
      });
      saveBoxesToStorage(newBoxes, snapshot.activeBoxId);
    },
    [snapshot.boxes, snapshot.activeBoxId]
  );

  const isLureInBox = useCallback(
    (slug: string, targetBoxId?: string): boolean => {
      const boxId = targetBoxId || snapshot.activeBoxId;
      const target = snapshot.boxes.find((b) => b.id === boxId);
      return Boolean(target && target.slugs.includes(slug));
    },
    [snapshot.boxes, snapshot.activeBoxId]
  );

  const toggleLureInBox = useCallback(
    (slug: string, targetBoxId?: string): boolean => {
      const boxId = targetBoxId || snapshot.activeBoxId;
      if (isLureInBox(slug, boxId)) {
        removeLureFromBox(slug, boxId);
        return false;
      } else {
        addLureToBox(slug, boxId);
        return true;
      }
    },
    [isLureInBox, removeLureFromBox, addLureToBox]
  );

  const setBoxTag = useCallback(
    (tag: string | undefined, targetBoxId?: string) => {
      const boxId = targetBoxId || snapshot.activeBoxId;
      const newBoxes = snapshot.boxes.map((b) =>
        b.id === boxId ? { ...b, tag, updatedAt: new Date().toISOString() } : b
      );
      saveBoxesToStorage(newBoxes, snapshot.activeBoxId);
    },
    [snapshot.boxes, snapshot.activeBoxId]
  );

  const createBox = useCallback(
    (name: string, tag?: string): LureBox => {
      const newBox: LureBox = {
        id: `box-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || `ボックス ${snapshot.boxes.length + 1}`,
        slugs: [],
        items: [],
        tag,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      saveBoxesToStorage([...snapshot.boxes, newBox], newBox.id);
      return newBox;
    },
    [snapshot.boxes]
  );

  const deleteBox = useCallback(
    (id: string) => {
      if (snapshot.boxes.length <= 1) {
        saveBoxesToStorage([DEFAULT_BOX], DEFAULT_BOX_ID);
        return;
      }
      const newBoxes = snapshot.boxes.filter((b) => b.id !== id);
      saveBoxesToStorage(newBoxes, newBoxes[0].id);
    },
    [snapshot.boxes]
  );

  const importSharedBox = useCallback(
    (shared: SharedBoxData): LureBox => {
      const newBox: LureBox = {
        id: `box-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: shared.name.trim() || '共有ボックス',
        slugs: shared.slugs,
        items: shared.items || shared.slugs.map((s) => ({ slug: s })),
        tag: shared.tag,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      saveBoxesToStorage([...snapshot.boxes, newBox], newBox.id);
      return newBox;
    },
    [snapshot.boxes]
  );

  return {
    boxes: snapshot.boxes,
    activeBox,
    activeBoxId: snapshot.activeBoxId,
    isLoaded: snapshot.isLoaded,
    setActiveBoxId,
    addLureToBox,
    removeLureFromBox,
    isLureInBox,
    toggleLureInBox,
    setBoxTag,
    createBox,
    deleteBox,
    importSharedBox,
    activeBoxCount: activeBox.slugs.length,
  };
}
