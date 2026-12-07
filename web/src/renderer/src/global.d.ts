interface Window {
  api?: {
    getVersion(): Promise<string>
    getLayout(): Promise<unknown>
  }
  electron?: unknown
}
