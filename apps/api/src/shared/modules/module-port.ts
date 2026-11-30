export type ModulePort<TRequest, TResult> = (
  request: TRequest,
) => Promise<TResult>;
