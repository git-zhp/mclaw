/**
 * Telemetry stub module
 * Placeholder for analytics/telemetry functionality
 */

export async function initTelemetry(): Promise<void> {
  // No-op - telemetry not implemented
}

export function captureTelemetryEvent(_eventName: string, _properties?: Record<string, unknown>): void {
  // No-op - telemetry not implemented
}

export function trackMetric(_metricName: string, _value: number, _tags?: Record<string, unknown>): void {
  // No-op - telemetry not implemented
}
