export class AsyncLocalStorage<T> {
  private currentStore?: T;

  disable() {
    this.currentStore = undefined;
  }

  getStore() {
    return this.currentStore;
  }

  run<R>(store: T, callback: (...args: any[]) => R, ...args: any[]) {
    const previousStore = this.currentStore;
    this.currentStore = store;

    try {
      return callback(...args);
    } finally {
      this.currentStore = previousStore;
    }
  }

  enterWith(store: T) {
    this.currentStore = store;
  }

  exit<R>(callback: (...args: any[]) => R, ...args: any[]) {
    const previousStore = this.currentStore;
    this.currentStore = undefined;

    try {
      return callback(...args);
    } finally {
      this.currentStore = previousStore;
    }
  }
}

export default { AsyncLocalStorage };
