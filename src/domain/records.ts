import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {key: 'text', label: '领读文字（用 | 标出不可拆意群）', type: 'text'},
  {key: 'voices', label: '读法', type: 'select', options: ['领读', '齐读', '问答']},
  {key: 'order', label: '页序', type: 'number', min: 1, max: 300, step: 1},
]

export const seedRecords: Item[] = [
  {id: 'Y01', name: '纸伞开场', group: '《小伞沿河走》', values: {text: '豆豆撑起|一把黄纸伞，|踩过湿湿的青石板，|去找河岸边的风。', voices: '领读', order: 1}, note: '“一把黄纸伞”连读，末尾请孩子找一找画面里的风。'},
  {id: 'Y02', name: '檐下雨点', group: '《小伞沿河走》', values: {text: '檐下的雨|一滴、两滴，|先打在小伞上，|又落进蓝布袋里。', voices: '齐读', order: 2}, note: '数雨点时请孩子用手指打出节拍。'},
  {id: 'Y03', name: '木桥问题', group: '《小伞沿河走》', values: {text: '木桥吱呀一声，|你听见|是谁先过桥吗？', voices: '问答', order: 3}, note: '提问以后留出回答时间。'},
  {id: 'Y04', name: '折回河湾', group: '《小伞沿河走》', values: {text: '沿着低低的柳堤，|豆豆转过河湾，|把伞轻轻往后一举，|天空就露了出来。', voices: '领读', order: 4}, note: '边走边举伞，同一动作连读。'},
  {id: 'Y05', name: '风的应答', group: '《小伞沿河走》', values: {text: '我在桥这边，|风在桥那边。|我们隔着|一条闪亮的河，|慢慢打招呼。', voices: '齐读', order: 5}, note: '两组孩子分别领读“这边”和“那边”。'},
  {id: 'Y06', name: '合上雨伞', group: '《小伞沿河走》', values: {text: '回家的时候，|豆豆把还沾着雨水的小伞轻轻合上。|你最喜欢哪一页？', voices: '问答', order: 6}, note: '长动作组需保留完整，记录是否超过推荐时长。'},
]
