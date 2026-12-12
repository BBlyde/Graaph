export function getSplitColor(key) {
    const variable = `--split-color-${key}`
    const color = getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
    if (!color) throw new Error(`Missing CSS variable: ${variable}`)
    return color
}
