/**
 * Editable test copy for the regex tool.
 * Keep this broad: Latin, CJK, numbers, emails, URLs, dates, UUIDs,
 * IP addresses, currency, colors, code, punctuation and emoji.
 */
export const REGEX_SAMPLE_PATTERN = String.raw`\b[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}\b`;

export const REGEX_SAMPLE_TEXT = `正则表达式测试文本

邮箱：hello@example.com、support@cantstop.win；备用 dev+regex@mail.example.org。
网址：https://cantstop.win/regex?from=test&page=2 与 http://example.com/path。
日期：2026-12-01 12:30:45；2026/12/01；12-01-2026。
标识：UUID 550e8400-e29b-41d4-a716-446655440000；IPv4 192.168.1.10、10.0.0.1。
电话：+86 138-0013-8000；端口 8080；版本 v1.2.3。
数据：{"name":"Cantstop","count":8,"enabled":true}。
HTML：<p class="note">Hello, <strong>world</strong>!</p>。
中文日期：2026年12月1日 星期二。
价格：¥99.00 / $12.50 / €8.90；颜色：#1f2937、#fff、#a78bfa。
中文：浏览器本地工具箱，支持图片、音频、文本与时间工具。
标点：，。！？；：“”‘’（）【】《》——……
English: The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs.
Emoji: 😀 🎉 ❤️ 👍🏽 🧑‍💻；符号：© ® ™ € £ ¥ × ÷ ± ≈ ≤ ≥。
代码：const pattern = /\\b\\w+\\b/g; if (count > 0) { console.log('matched', count); }
缩进与空行：
  第一项：alpha@example.net
  第二项：beta@example.org
`;
