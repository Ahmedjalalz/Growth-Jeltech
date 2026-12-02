export interface AiGenerateRequest {
  prompt: string
  systemInstruction?: string
  model?: string
}

export interface AiRawResult {
  text: string
  model: string
  inputTokens: number
  outputTokens: number
}

export interface AiProvider {
  readonly name: string
  generateJson(request: AiGenerateRequest): Promise<AiRawResult>
}

export interface GenerateStructuredOptions<TOutput> {
  orgId: string
  promptId: string
  systemInstruction?: string
  /** Optional fixture returned when USE_MOCK_PROVIDERS=true */
  mockResponse?: TOutput
  /** Optional custom provider override (primarily for testing or swapping backends) */
  provider?: AiProvider
}

export interface AiRunRecord {
  orgId: string
  promptId: string
  model: string
  inputTokens: number
  outputTokens: number
  latencyMs: number
  ok: boolean
  errorMessage?: string
}
