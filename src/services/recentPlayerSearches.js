const storageKey = 'graaph:recent-player-searches'

export function loadRecentPlayers(storage = localStorage) {
    const storedPlayers = storage.getItem(storageKey)
    if (storedPlayers === null) return []

    const parsedPlayers = JSON.parse(storedPlayers)
    if (!Array.isArray(parsedPlayers) || parsedPlayers.some(player => typeof player !== 'string')) {
        throw new Error('Stored player history must be an array of names.')
    }

    const uniquePlayers = new Map()
    for (const player of parsedPlayers) {
        const name = player.trim()
        const normalizedName = name.toLowerCase()
        if (name && !uniquePlayers.has(normalizedName)) uniquePlayers.set(normalizedName, name)
    }
    return [...uniquePlayers.values()].slice(0, 10)
}

export function saveRecentPlayer(name, recentPlayers, storage = localStorage) {
    const trimmedName = name.trim()
    if (!trimmedName) return recentPlayers

    const updatedPlayers = [
        trimmedName,
        ...recentPlayers.filter(player => player.toLowerCase() !== trimmedName.toLowerCase())
    ].slice(0, 10)

    storage.setItem(storageKey, JSON.stringify(updatedPlayers))
    return updatedPlayers
}
