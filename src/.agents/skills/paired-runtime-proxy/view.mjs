const labels = {
  idle: '等待连接',
  lookup: '选择路由',
  tunnel: '代理隧道',
  direct: '直连',
  connected: '已连接',
  failed: '失败'
}
export const state = ({ phase }) => ({
  首次连接: labels[phase[1]],
  再次连接: labels[phase[2]]
})
export const step = (action, from, to) => {
  const i = from.phase[1] === to.phase[1] ? 2 : 1
  const next = to.phase[i]
  if (action.startsWith('Fallback')) {
    return '尝试直连'
  }
  if (next === 'lookup') {
    return '读取配置'
  }
  if (next === 'direct') {
    return '无需代理'
  }
  if (next === 'tunnel') {
    return '使用代理'
  }
  if (from.phase[i] === 'lookup') {
    return '拒绝配置'
  }
  return next === 'failed' ? '连接失败' : '连接成功'
}
