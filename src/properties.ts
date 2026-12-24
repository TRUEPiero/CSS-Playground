export const sides = ['top', 'right', 'bottom', 'left']
export function isLength(prop: string) {
  return sides.includes(prop) || /^(margin|padding)|(?:width|height|radius|gap|basis)$|^(font-size|letter-spacing)$/.test(prop) && prop !== 'line-height'
}

export const groups = {
  Layout: ['display', 'overflow', 'box-sizing', 'content'],
  Size: ['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height'],
  Position: ['position', 'top', 'right', 'bottom', 'left', 'translate', 'z-index'],
  Flex: ['flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'order'],
  Grid: ['grid-template-columns', 'grid-template-rows', 'grid-auto-flow', 'grid-auto-columns',
    'grid-auto-rows', 'grid-column', 'grid-row', 'grid-area', 'justify-items', 'justify-self'],
  Alignment: ['justify-content', 'align-items', 'align-content', 'align-self', 'gap', 'row-gap', 'column-gap'],
  Spacing: [
    'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  ],
  Typography: [
    'color', 'font-family', 'font-size', 'font-weight', 'line-height',
    'letter-spacing', 'text-align', 'white-space', 'overflow-wrap',
    'text-transform', 'text-decoration', 'text-overflow', '-webkit-line-clamp', '-webkit-box-orient',
  ],
  Background: ['background-color', 'background-image', 'background-position', 'background-size', 'background-repeat'],
  Border: [
    'border-style', 'border-width', 'border-color', 'border-radius',
    ...sides.flatMap(side => ['width', 'style', 'color'].map(part => 'border-' + side + '-' + part)),
    ...['top-left', 'top-right', 'bottom-left', 'bottom-right'].map(corner => 'border-' + corner + '-radius'),
  ],
  Effects: ['opacity', 'box-shadow', 'text-shadow', 'visibility', 'filter', 'backdrop-filter', 'transform', 'transition'],
  Animation: ['animation', 'animation-name', 'animation-duration', 'animation-delay',
    'animation-timing-function', 'animation-iteration-count', 'animation-direction',
    'animation-fill-mode', 'animation-play-state'],
}

export const choices: Record<string, string[]> = {
  'text-transform': ['none', 'capitalize', 'uppercase', 'lowercase'],
  'text-decoration': ['none', 'underline', 'overline', 'line-through'],
  'text-overflow': ['clip', 'ellipsis'],
  '-webkit-box-orient': ['vertical', 'horizontal'],
  'background-position': ['center', 'top', 'bottom', 'left', 'right'],
  'background-size': ['auto', 'cover', 'contain'],
  'background-repeat': ['no-repeat', 'repeat', 'repeat-x', 'repeat-y', 'space', 'round'],
  'animation-direction': ['normal', 'reverse', 'alternate', 'alternate-reverse'],
  'animation-play-state': ['running', 'paused'],
  'animation-timing-function': ['ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out'],
  'animation-fill-mode': ['none', 'forwards', 'backwards', 'both'],
  'box-sizing': ['content-box', 'border-box'],
  'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
  'flex-wrap': ['nowrap', 'wrap', 'wrap-reverse'],
  'grid-auto-flow': ['row', 'column', 'row dense', 'column dense'],
  'justify-content': ['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly', 'stretch'],
  'align-content': ['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly', 'stretch'],
  'align-items': ['start', 'center', 'end', 'stretch', 'baseline'],
  'align-self': ['auto', 'start', 'center', 'end', 'stretch', 'baseline'],
  'justify-items': ['start', 'center', 'end', 'stretch'],
  'justify-self': ['auto', 'start', 'center', 'end', 'stretch'],
  display: ['block', 'inline', 'inline-block', 'flex', 'grid', 'none'],
  position: ['static', 'relative', 'absolute', 'fixed', 'sticky'],
  overflow: ['auto', 'hidden', 'scroll', 'visible', 'clip'],
  'font-weight': ['normal', 'bold', '400', '500', '600', '700'],
  'text-align': ['left', 'center', 'right', 'justify'],
  'white-space': ['normal', 'nowrap', 'pre', 'pre-wrap'],
  'overflow-wrap': ['normal', 'break-word', 'anywhere'],
  'background-image': ['none'],
  'border-style': ['none', 'solid', 'dashed', 'dotted', 'double'],
  visibility: ['visible', 'hidden'],
}

export const properties = Object.values(groups).flat()
