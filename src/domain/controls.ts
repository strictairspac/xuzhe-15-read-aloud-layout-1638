import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {key: 'width', label: '建议每行最长', type: 'number', unit: '字', min: 4, max: 40, step: 1},
  {key: 'speed', label: '领读速度', type: 'number', unit: '字/分钟', min: 40, max: 360, step: 1},
  {key: 'breath', label: '普通换气间隔', type: 'number', unit: '秒', min: 0, max: 5, step: 0.1},
  {key: 'response', label: '每段问答留时', type: 'number', unit: '秒', min: 0, max: 30, step: 0.5},
]

export const scenarios: Scenario[] = [
  {name: '常规故事圈', description: '一个小圈轮读，兼顾句子连贯和节奏。', values: {width: 16, speed: 132, breath: 0.6, response: 3}},
  {name: '入门点读', description: '压缩每行字量，放慢领读并给问答多留时间。', values: {width: 8, speed: 96, breath: 0.9, response: 5}},
  {name: '绘本接续预演', description: '熟悉绘本的孩子练接读，放宽行宽并加快语速。', values: {width: 22, speed: 168, breath: 0.4, response: 2}},
]
