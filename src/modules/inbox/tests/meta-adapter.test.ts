import { afterEach, describe, expect, it } from 'vitest'
import {
  getMessagingProvider,
  isWithinMessagingWindow,
  MessagingWindowClosedError,
  MockMessagingProvider,
  RealMessagingProvider,
  UnknownTemplateError,
} from '../../../integrations/meta'

const ORIGINAL_USE_MOCK = process.env.USE_MOCK_PROVIDERS
const ORIGINAL_GRAPH_VERSION = process.env.META_GRAPH_VERSION

afterEach(() => {
  if (ORIGINAL_USE_MOCK === undefined) {
    delete process.env.USE_MOCK_PROVIDERS
  } else {
    process.env.USE_MOCK_PROVIDERS = ORIGINAL_USE_MOCK
  }
  if (ORIGINAL_GRAPH_VERSION === undefined) {
    delete process.env.META_GRAPH_VERSION
  } else {
    process.env.META_GRAPH_VERSION = ORIGINAL_GRAPH_VERSION
  }
})

describe('meta messaging adapter', () => {
  it('selects mock vs real provider via USE_MOCK_PROVIDERS and pins META_GRAPH_VERSION', () => {
    process.env.USE_MOCK_PROVIDERS = 'true'
    const mockProvider = getMessagingProvider()
    expect(mockProvider).toBeInstanceOf(MockMessagingProvider)
    expect(mockProvider.mode).toBe('mock')
    expect(mockProvider.devMode).toBe(true)

    process.env.USE_MOCK_PROVIDERS = 'false'
    process.env.META_GRAPH_VERSION = 'v22.0'
    const realProvider = getMessagingProvider()
    expect(realProvider).toBeInstanceOf(RealMessagingProvider)
    expect(realProvider.mode).toBe('dev_live')
    expect((realProvider as RealMessagingProvider).graphVersion).toBe('v22.0')
  })

  it('seeds multi-channel synthetic conversations with open and closed 24h WhatsApp windows', async () => {
    const fixedNow = new Date('2026-12-22T12:00:00.000Z')
    const provider = new MockMessagingProvider({ nowFn: () => fixedNow })

    const channels = await provider.listChannels()
    expect(channels.map((ch) => ch.provider)).toEqual(['whatsapp', 'instagram', 'messenger'])
    expect(channels.every((ch) => ch.isMock)).toBe(true)

    const conversations = await provider.listSeededConversations(fixedNow)
    const waOpen = conversations.find((c) => c.key === 'wa-open-24h')
    const waClosed = conversations.find((c) => c.key === 'wa-closed-24h')
    const ig = conversations.find((c) => c.provider === 'instagram')
    const fb = conversations.find((c) => c.provider === 'messenger')

    expect(waOpen).toBeDefined()
    expect(waClosed).toBeDefined()
    expect(ig).toBeDefined()
    expect(fb).toBeDefined()

    expect(isWithinMessagingWindow(waOpen?.lastInboundAt, fixedNow)).toBe(true)
    expect(isWithinMessagingWindow(waClosed?.lastInboundAt, fixedNow)).toBe(false)
    expect(isWithinMessagingWindow(null, fixedNow)).toBe(false)
  })

  it('enforces WhatsApp 24h window and allows approved template fallback', async () => {
    const fixedNow = new Date('2026-12-22T12:00:00.000Z')
    const provider = new MockMessagingProvider({ nowFn: () => fixedNow })

    const openInbound = new Date(fixedNow.getTime() - 2 * 60 * 60 * 1000).toISOString()
    const closedInbound = new Date(fixedNow.getTime() - 30 * 60 * 60 * 1000).toISOString()

    // Free-form reply succeeds inside 24h window
    const okRes = await provider.sendMessage({
      provider: 'whatsapp',
      channelExternalAccountId: 'mock-wa-phone-001',
      externalRecipientId: '15550101001',
      messageType: 'text',
      body: 'Yes, Saturday at 9 AM works.',
      lastInboundAt: openInbound,
    })
    expect(okRes.deliveryStatus).toBe('sent')
    expect(okRes.isMock).toBe(true)
    expect(okRes.usedTemplate).toBe(false)

    // Free-form reply fails after 24h window
    await expect(
      provider.sendMessage({
        provider: 'whatsapp',
        channelExternalAccountId: 'mock-wa-phone-001',
        externalRecipientId: '15550101002',
        messageType: 'text',
        body: 'Following up on your quote.',
        lastInboundAt: closedInbound,
      })
    ).rejects.toBeInstanceOf(MessagingWindowClosedError)

    // Template message succeeds after 24h window
    const tplRes = await provider.sendMessage({
      provider: 'whatsapp',
      channelExternalAccountId: 'mock-wa-phone-001',
      externalRecipientId: '15550101002',
      messageType: 'template',
      templateName: 'quote_followup',
      templateVariables: ['Bilal', 'Q-1042'],
      lastInboundAt: closedInbound,
    })
    expect(tplRes.usedTemplate).toBe(true)
    expect(tplRes.deliveryStatus).toBe('sent')

    // Unknown template rejected
    await expect(
      provider.sendMessage({
        provider: 'whatsapp',
        channelExternalAccountId: 'mock-wa-phone-001',
        externalRecipientId: '15550101002',
        messageType: 'template',
        templateName: 'does_not_exist',
        lastInboundAt: closedInbound,
      })
    ).rejects.toBeInstanceOf(UnknownTemplateError)
  })

  it('normalizes mock webhook payloads and safely rejects malformed input', () => {
    const provider = new MockMessagingProvider()

    const parsed = provider.parseWebhookPayload({
      events: [
        {
          provider: 'whatsapp',
          channelExternalAccountId: 'mock-wa-phone-001',
          externalMessageId: 'mock-wamid-webhook-1',
          senderExternalId: '15550101099',
          senderName: 'Test Lead',
          body: 'Hi there!',
        },
      ],
    })
    expect(parsed).toHaveLength(1)
    expect(parsed[0].externalMessageId).toBe('mock-wamid-webhook-1')
    expect(parsed[0].messageType).toBe('text')

    expect(provider.parseWebhookPayload({ invalid: true })).toEqual([])
  })

  it('keeps listChannels unimplemented and requires META_PAGE_ACCESS_TOKEN for live Instagram sends', async () => {
    const realProvider = new RealMessagingProvider({ graphVersion: 'v21.0', pageAccessToken: '' })

    await expect(realProvider.listChannels()).rejects.toThrow(/not wired yet/)
    await expect(
      realProvider.sendMessage({
        provider: 'instagram',
        channelExternalAccountId: '123',
        externalRecipientId: '456',
        messageType: 'text',
        body: 'Hello',
      })
    ).rejects.toThrow(/META_PAGE_ACCESS_TOKEN/)
    expect(realProvider.parseWebhookPayload({})).toEqual([])
  })
})
