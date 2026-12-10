declare module "skeleton-tracing-js" {
  const tracer: {
    fromBoolArray(
      mask: Uint8Array,
      width: number,
      height: number,
    ): {
      polylines: [number, number][][];
    };
  };
  export default tracer;
}
