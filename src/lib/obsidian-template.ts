export const OBSIDIAN_CLIPPER_TEMPLATE = {
  schemaVersion: '0.1.0',
  name: 'x-plugin Post',
  behavior: 'create',
  noteNameFormat: '{{meta:name:xm-title|safe_name}}',
  path: 'Clippings/X',
  noteContentFormat:
    '> **{{meta:name:xm-author}}** ({{meta:name:xm-handle}}) · {{meta:name:xm-published-at}} · [查看原推 ↗]({{meta:name:xm-url}})\n\n{{content}}\n',
  context: '',
  properties: [
    { name: 'type', value: 'x-post', type: 'text' },
    { name: 'avatar', value: '{{meta:name:xm-avatar}}', type: 'text' },
    { name: 'author', value: '{{meta:name:xm-author}}', type: 'text' },
    { name: 'handle', value: '{{meta:name:xm-handle}}', type: 'text' },
    { name: 'url', value: '{{meta:name:xm-url}}', type: 'text' },
    { name: 'published', value: '{{meta:name:xm-published}}', type: 'date' },
    { name: 'published_at', value: '{{meta:name:xm-published-at}}', type: 'text' },
    { name: 'saved_at', value: '{{date|date:"YYYY-MM-DD"}}', type: 'date' },
    { name: 'summary', value: '{{meta:name:xm-summary}}', type: 'text' },
    { name: 'tags', value: 'clippings/x', type: 'multitext' },
  ],
  triggers: ['/^https:\\/\\/(x|twitter)\\.com\\/[A-Za-z0-9_]+\\/status\\/\\d+/'],
};

export const OBSIDIAN_CLIPPER_TEMPLATE_JSON = JSON.stringify(OBSIDIAN_CLIPPER_TEMPLATE, null, 2);

export const OBSIDIAN_BASE_YAML = `filters:
  and:
    - 'type == "x-post"'

formulas:
  avatar_img: 'if(avatar, image(avatar.toString()), "")'
  original_link: 'if(url, link(url.toString(), "原推 ↗"), "")'
  tweet_card: 'html("<div class=\\"xm-tweet-card\\"><div class=\\"xm-tc-head\\">" + if(avatar, "<img class=\\"xm-tc-avatar\\" src=\\"" + escapeHTML(avatar.toString()) + "\\" alt=\\"\\" />", "") + "<div class=\\"xm-tc-author\\"><span class=\\"xm-tc-name\\">" + escapeHTML(if(author, if(author.isType("list"), author.join(", "), author.toString()), "")) + "</span><span class=\\"xm-tc-handle\\">" + escapeHTML(if(handle, handle.toString(), "")) + "</span></div></div><a class=\\"internal-link xm-tc-body\\" data-href=\\"" + escapeHTML(file.path) + "\\" href=\\"" + escapeHTML(file.path) + "\\">" + escapeHTML(if(summary, summary.toString(), file.basename)) + "</a><div class=\\"xm-tc-foot\\"><span class=\\"xm-tc-time\\">" + escapeHTML(if(published_at, if(published_at.isType("date"), published_at.format("YYYY-MM-DD HH:mm"), published_at.toString()), "")) + "</span>" + if(url, "<a class=\\"xm-tc-ext\\" href=\\"" + escapeHTML(url.toString()) + "\\" target=\\"_blank\\" rel=\\"noopener\\">原推 ↗</a>", "") + "</div></div>")'

properties:
  formula.avatar_img:
    displayName: "头像"
  formula.tweet_card:
    displayName: "推文"
  file.name:
    displayName: "标题"
  note.author:
    displayName: "名称"
  note.handle:
    displayName: "ID"
  note.summary:
    displayName: "摘要"
  formula.original_link:
    displayName: "原始链接"
  note.published_at:
    displayName: "发布时间"
  note.saved_at:
    displayName: "收藏时间"

views:
  - type: cards
    name: "推文卡片视图"
    cardSize: 310
    sort:
      - property: saved_at
        direction: DESC
      - property: published_at
        direction: DESC
    order:
      - formula.tweet_card

  - type: table
    name: "推文收藏列表"
    sort:
      - property: saved_at
        direction: DESC
      - property: published_at
        direction: DESC
    order:
      - formula.avatar_img
      - file.name
      - author
      - handle
      - summary
      - formula.original_link
      - published_at
      - saved_at
`;
