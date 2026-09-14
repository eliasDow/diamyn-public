/** Tracks in-flight Office operations without coupling adapters to UI components. */
export interface LoadingState {
  operationId: string;
  operation: string;
  category: string;
  message: string;
  progress: number;
  isLoading: boolean;
  success?: boolean;
  error?: string;
}

export class OperationTracker {
  private readonly operations = new Map<string, LoadingState>();

  constructor(private readonly onChange: (state: LoadingState) => void) {}

  start(
    operationId: string,
    operation: string,
    category: string,
    message = "",
  ): void {
    this.publish({
      operationId,
      operation,
      category,
      message,
      progress: 0,
      isLoading: true,
    });
  }

  update(operationId: string, progress: number, message?: string): void {
    const state = this.operations.get(operationId);
    if (!state) return;
    this.publish({
      ...state,
      progress: Math.max(0, Math.min(100, progress)),
      message: message ?? state.message,
    });
  }

  end(operationId: string, success: boolean, error?: string): void {
    const state = this.operations.get(operationId);
    if (!state) return;
    this.operations.delete(operationId);
    this.onChange({
      ...state,
      isLoading: false,
      progress: success ? 100 : state.progress,
      success,
      error,
    });
  }

  get(operationId: string): LoadingState | null {
    const state = this.operations.get(operationId);
    return state ? { ...state } : null;
  }

  isLoading(operationId?: string): boolean {
    return operationId
      ? this.operations.has(operationId)
      : this.operations.size > 0;
  }

  private publish(state: LoadingState): void {
    this.operations.set(state.operationId, state);
    this.onChange({ ...state });
  }
}
