export function mount(create) {
  const instance = create();
  let disposed = false;

  return {
    instance,
    dispose() {
      if (disposed) return;
      disposed = true;
      instance?.destroy?.();
    },
  };
}
