import dayjs from 'dayjs'
import {isNumber} from './string-utils'

export function metroGoConfigFromQuery(query) {
    if (!isNumber(query.fromMainId) || !isNumber(query.toMainId)) return null
    const depTime = dayjs(query.depTime)
    return {
        from: query.fromMainId,
        to: query.toMainId,
        depTime: depTime.isValid() ? depTime : dayjs(),
        viaIds: typeof query.viaIds === 'string' && /^\d+(,\d+)*$/.test(query.viaIds)
            ? query.viaIds.split(',').map(Number) : [],
    }
}

/**
 *
 * @param path
 * @param queryParams
 * @returns {module:url.URL}
 */
export const buildUrl = (path, queryParams) => {
    const raw = new URL(window.location.href)
    const newUrl = new URL(raw.origin + raw.pathname)
    if (queryParams) {
        newUrl.hash = `#${path}?${new URLSearchParams(queryParams).toString()}`
    }
    return newUrl
}
