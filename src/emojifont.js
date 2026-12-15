// WebKit gives system-ui and ui-rounded priority for emoji with a variation
// selector, even after Blorbit Emoji. Keep those generic families out of its stack.
export function fixEmojiFont() {
  if (CSS.supports('font-tech(color-sbix)') && !CSS.supports('font-tech(color-COLRv1)')) {
    document.documentElement.style.setProperty('--system-fonts', "'SF Pro Rounded', sans-serif");
  }
}
