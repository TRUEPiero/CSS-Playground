const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true })

export function readColor(value: string) {
  if (!pixel) return { hex: '#000000', alpha: 100 }
  pixel.clearRect(0, 0, 1, 1)
  pixel.fillStyle = '#000000'
  pixel.fillStyle = value
  pixel.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data
  const hex = [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('')
  return { hex: '#' + hex, alpha: Math.round(a * 100 / 255) }
}

export function withAlpha(hex: string, percent: number) {
  return hex + Math.round(255 * percent / 100).toString(16).padStart(2, '0')
}
