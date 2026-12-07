import { normalizeM3uUrl } from '@/services/m3u';

describe('normalizeM3uUrl', () => {
  it('给缺协议的地址补 http://', () => {
    expect(normalizeM3uUrl('192.168.9.23:8091/')).toBe('http://192.168.9.23:8091/');
  });

  it('保留已有协议，不重复加', () => {
    expect(normalizeM3uUrl('http://192.168.9.23:8090/live.m3u')).toBe(
      'http://192.168.9.23:8090/live.m3u',
    );
    expect(normalizeM3uUrl('https://example.com/a.m3u')).toBe('https://example.com/a.m3u');
  });

  it('去掉首尾空白与误粘的引号', () => {
    expect(normalizeM3uUrl('  "http://a.b/c.m3u"  ')).toBe('http://a.b/c.m3u');
    expect(normalizeM3uUrl("<http://a.b/c.m3u>")).toBe('http://a.b/c.m3u');
  });

  it('空串 / 纯空白返回空串', () => {
    expect(normalizeM3uUrl('')).toBe('');
    expect(normalizeM3uUrl('   ')).toBe('');
  });
});
