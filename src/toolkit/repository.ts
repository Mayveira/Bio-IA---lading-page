import type { Initiative } from './project';

export async function openProjects(workspace?: string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(workspace ? 'bio-ia-toolkit-' + workspace : 'bio-ia-toolkit', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('initiatives', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Feche outras abas do Toolkit e recarregue.'));
  });
  db.onversionchange = () => db.close();

  function transaction<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction('initiatives', mode);
      const request = operation(tx.objectStore('initiatives'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? new Error('A operação local foi interrompida.'));
    });
  }

  function change(project: Initiative, remove = false) {
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('initiatives', 'readwrite');
      const store = tx.objectStore('initiatives');
      const current = store.get(project.id);
      let conflict = false;
      current.onsuccess = () => {
        if (current.result?.revision !== project.revision) {
          conflict = true;
          tx.abort();
          return;
        }
        if (remove) store.delete(project.id);
        else store.put({ ...project, revision: project.revision + 1 });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(conflict ? new Error('A iniciativa mudou em outra aba. Reabra a página.') :
        tx.error ?? new Error('A alteração não foi gravada.'));
    });
  }

  return {
    list: () => transaction<Initiative[]>('readonly', store => store.getAll()),
    add: (project: Initiative) => transaction('readwrite', store => store.add(project)),
    save: (project: Initiative) => change(project),
    remove: (project: Initiative) => change(project, true),
  };
}
