import { GoogleGenAI } from '@google/genai'
import { getServerEnv, requireServerEnv } from '../env'
import type { AiGenerateRequest, AiProvider, AiRawResult } from './types'

export class GeminiAiProvider implements AiProvider {
  readonly name = 'gemini'

  async generateJson(request: AiGenerateRequest): Promise<AiRawResult> {
    const env = getServerEnv()
    const apiKey = requireServerEnv('GEMINI_API_KEY')
    const model = request.model ?? env.GEMINI_MODEL

    const ai = new GoogleGenAI({ apiKey })
    const response = await ai.models.generateContent({
      model,
      contents: request.prompt,
      config: {
        systemInstruction: request.systemInstruction,
        responseMimeType: 'application/json',
      },
    })

    const text = response.text ?? ''
    if (!text.trim()) {
      throw new Error('Gemini returned an empty response.')
    }

    return {
      text,
      model,
      inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
    }
  }
}
