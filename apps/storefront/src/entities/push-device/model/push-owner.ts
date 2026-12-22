const OWNER_KEY = 'ratingo:push-owner:v1';

let ownerWithoutStorage: string | null = null;

export const pushOwner = {
  read(): string | null {
    try {
      return window.localStorage.getItem(OWNER_KEY);
    } catch {
      return ownerWithoutStorage;
    }
  },
  write(userId: string): void {
    try {
      window.localStorage.setItem(OWNER_KEY, userId);
    } catch {
      ownerWithoutStorage = userId;
    }
  },
  clear(): void {
    try {
      window.localStorage.removeItem(OWNER_KEY);
    } catch {
      ownerWithoutStorage = null;
    }
  },
  onChangeInOtherTab(listener: () => void): () => void {
    const onStorage = ({ key }: StorageEvent) => {
      if (key === OWNER_KEY) listener();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  },
};
