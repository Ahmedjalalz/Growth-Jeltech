import { getServerEnv } from '../env'
import type { AiGenerateRequest, AiProvider, AiRawResult } from './types'

export class MockAiProvider implements AiProvider {
  readonly name = 'mock'
  private readonly fixture: unknown

  constructor(fixture?: unknown) {
    this.fixture = fixture ?? { ok: true, estimated: true }
  }

  async generateJson(request: AiGenerateRequest): Promise<AiRawResult> {
    const env = getServerEnv()
    const model = request.model ?? `mock:${env.GEMINI_MODEL}`
    const text = JSON.stringify(this.fixture)

    return {
      text,
      model,
      inputTokens: Math.ceil(request.prompt.length / 4),
      outputTokens: Math.ceil(text.length / 4),
    }
  }
}
