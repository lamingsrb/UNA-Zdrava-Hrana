import { expect, test } from '@playwright/test'
import { pickClientIp } from '../../src/lib/shop/client-ip'

// Čista funkcija, bez pregledača: koja adresa ulazi u ograničenja po IP-u.
function from(values: Record<string, string>) {
  return (name: string): string | null => (Object.prototype.hasOwnProperty.call(values, name) ? values[name] : null)
}

test.describe('IP klijenta', () => {
  test('Vercel: platformska zaglavlja redom', () => {
    expect(pickClientIp(from({ 'x-vercel-forwarded-for': '198.51.100.7', 'x-forwarded-for': '203.0.113.1' }))).toBe('198.51.100.7')
    expect(pickClientIp(from({ 'x-forwarded-for': ' 203.0.113.1 , 10.0.0.1' }))).toBe('203.0.113.1')
    expect(pickClientIp(from({ 'x-real-ip': '2001:db8::5' }))).toBe('2001:db8::5')
    expect(pickClientIp(from({}))).toBe('unknown')
  })

  test('iza Cloudflare tunela važi samo CF-Connecting-IP', () => {
    const spoofed = { 'x-vercel-forwarded-for': '203.0.113.9', 'x-forwarded-for': '203.0.113.9', 'x-real-ip': '203.0.113.9' }
    expect(pickClientIp(from({ ...spoofed, 'cf-connecting-ip': '198.51.100.23' }), 'cf-connecting-ip')).toBe('198.51.100.23')
    expect(pickClientIp(from({ 'cf-connecting-ip': '2001:db8::1' }), ' CF-Connecting-IP ')).toBe('2001:db8::1')
    expect(pickClientIp(from(spoofed), 'cf-connecting-ip')).toBe('unknown')
    expect(pickClientIp(from({ 'cf-connecting-ip': '198.51.100.23, 203.0.113.9' }), 'cf-connecting-ip')).toBe('unknown')
    expect(pickClientIp(from({ 'cf-connecting-ip': '<script>' }), 'cf-connecting-ip')).toBe('unknown')
    expect(pickClientIp(from({ 'cf-connecting-ip': '198.51.100.23' }), 'cf connecting ip')).toBe('unknown')
  })
})
