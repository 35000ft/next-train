import axios from 'axios'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import {md5} from '../utils/crypto_utils'

dayjs.extend(utc)

// Keep the service's local clock time as well as the instant (including overnight trips).
function localTime(value) {
    const offset = value.match(/[+-]\d{2}:\d{2}$/)
    return dayjs(value).utcOffset(offset ? offset[0] : 0)
}

function toSolution(itinerary, origin, destination, lineById) {
    const lineFor = id => lineById.get(String(id)) ?? {id, name: `#${id}`, color: '#616b75'}
    const pathNodes = new Map(itinerary.physical_path.map(node => [node.line_station_id, node]))
    const stationNames = new Map([[Number(origin.id), origin.name], [Number(destination.id), destination.name]])
    for (const segment of itinerary.segments) {
        for (const stop of segment.stops) {
            stationNames.set(stop.station_id, stop.station_name)
        }
    }
    const segments = itinerary.segments.map(segment => {
        const leg = {
            type: segment.type,
            depStationId: segment.from_station_id,
            arrStationId: segment.to_station_id,
            depStationName: stationNames.get(segment.from_station_id) ?? String(segment.from_station_id),
            arrStationName: stationNames.get(segment.to_station_id) ?? String(segment.to_station_id),
            depTime: localTime(segment.departure_time),
            arrTime: localTime(segment.arrival_time),
        }
        if (segment.type === 'transfer') {
            return {
                ...leg, distance: segment.walking_distance_m, needTime: segment.duration_sec,
                fromLine: lineFor(segment.line_id), toLine: lineFor(segment.to_line_id),
            }
        }
        const stops = segment.stops.map(stop => ({
            stationId: stop.station_id,
            stationName: stop.station_name,
            lineId: stop.line_id,
            platform: stop.platform,
            dep: localTime(stop.departure_time),
            arr: localTime(stop.arrival_time),
        }))
        // Keep the order of lines traversed by this train, including through services.
        const lines = []
        let previousLineId
        for (const id of segment.line_station_ids) {
            const node = pathNodes.get(id)
            if (!node || node.line_id === previousLineId) continue
            lines.push(lineFor(node.line_id))
            previousLineId = node.line_id
        }
        if (!lines.length) lines.push(lineFor(segment.line_id))
        return {
            ...leg,
            lines,
            id: segment.train_id,
            scheduleId: segment.schedule_id,
            categories: [],
            trainInfo: {id: segment.train_id, date: leg.depTime.format('YYYY-MM-DD')},
            stops,
        }
    })
    const depTime = localTime(itinerary.departure_time)
    const arrTime = localTime(itinerary.arrival_time)
    const signature = itinerary.segments.map(s => [
        s.type, s.train_id, s.transfer_id, s.line_station_ids, s.departure_time, s.arrival_time,
    ])
    return {
        id: md5(JSON.stringify(signature)),
        depStationId: origin.id,
        arrStationId: destination.id,
        depTime,
        arrTime,
        totalTime: itinerary.total_duration_sec,
        waitingTime: itinerary.waiting_time_sec,
        transferTimes: itinerary.transfer_count,
        walkDistance: itinerary.walking_distance_m,
        segments,
        trains: segments.filter(leg => leg.type === 'train'),
    }
}

function timetableDepartures(data) {
    return (data?.schedules || []).flatMap(direction =>
        Object.entries(direction).flatMap(([stationId, departures]) => {
            const stationName = data.stationMap?.[stationId]?.name
            const terminal = stationName ? {stationId, stationName} : null
            return departures.map(([id, serviceSeconds, categories]) => ({
                id, serviceSeconds, categories, terminal,
            }))
        })
    )
}

async function loadTrainDetails(plans, getStationSchedule) {
    const schedules = new Map()
    await Promise.all(plans.flatMap(plan => plan.trains).map(async train => {
        const key = `${train.depStationId}/${train.scheduleId}`
        if (!schedules.has(key)) {
            schedules.set(key, getStationSchedule(train.depStationId, train.scheduleId)
                .then(timetableDepartures)
                .catch(() => []))
        }
        const rows = await schedules.get(key)
        const time = train.depTime
        const seconds = time.hour() * 3600 + time.minute() * 60 + time.second()
        const matches = rows.filter(row => row.serviceSeconds % 86400 === seconds)
        if (matches.length !== 1) return
        const {id, serviceSeconds, categories, terminal} = matches[0]
        train.terminal = terminal
        if (categories?.length) train.categories = categories
        train.trainInfo.id = id
        train.trainInfo.date = time.subtract(Math.floor(serviceSeconds / 86400), 'day').format('YYYY-MM-DD')
    }))
}

export async function fetchRoutePlans(origin, destination, departureTime, viaIds, getNetworkLines, getStationSchedule) {
    const baseURL = import.meta.env.VITE_NMTR_PLATFORM_API_BASE_URL || '/nmtr-platform/api/v1'
    const {data} = await axios.post('route-plans/', {
        origin_railsystem_code: origin.railsystemCode,
        destination_railsystem_code: destination.railsystemCode,
        origin_station_id: Number(origin.id),
        destination_station_id: Number(destination.id),
        departure_time: departureTime,
        via_station_ids: viaIds.map(Number),
    }, {baseURL})
    if (!data.itineraries.length) return []
    // The catalogue uses encoded ids for legacy lookups and realId for platform line_id.
    const lineById = new Map()
    try {
        for (const {id, realId, name, i18Name, color} of await getNetworkLines()) {
            lineById.set(String(realId ?? id), {id: realId ?? id, name, i18Name, color})
        }
    } catch (error) {
        console.warn('Metro Go line names unavailable', error)
    }
    const plans = data.itineraries.map(itinerary => toSolution(itinerary, origin, destination, lineById))
    await loadTrainDetails(plans, getStationSchedule)
    return plans
}
