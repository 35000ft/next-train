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

function toSolution(itinerary, origin, destination) {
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
            return {...leg, distance: segment.walking_distance_m, needTime: segment.duration_sec}
        }
        const stops = segment.stops.map(stop => ({
            stationId: stop.station_id,
            stationName: stop.station_name,
            lineId: stop.line_id,
            platform: stop.platform,
            dep: localTime(stop.departure_time),
            arr: localTime(stop.arrival_time),
        }))
        return {
            ...leg,
            id: segment.train_id,
            trainNumber: segment.train_number,
            trainInfo: {id: segment.train_id, date: leg.depTime.format('YYYY-MM-DD')},
            stops,
        }
    })
    const depTime = segments[0].depTime
    const arrTime = segments[segments.length - 1].arrTime
    const signature = itinerary.segments.map(s => [
        s.type, s.train_id, s.transfer_id, s.line_station_ids, s.departure_time, s.arrival_time,
    ])
    return {
        id: md5(JSON.stringify(signature)),
        depStationId: origin.id,
        arrStationId: destination.id,
        depTime,
        arrTime,
        totalTime: arrTime.diff(depTime, 'second'),
        transferTimes: itinerary.transfer_count,
        walkDistance: itinerary.walking_distance_m,
        segments,
        trains: segments.filter(leg => leg.type === 'train'),
    }
}

export async function fetchRoutePlans(origin, destination, departureTime, viaIds) {
    const baseURL = import.meta.env.VITE_NMTR_PLATFORM_API_BASE_URL || '/nmtr-platform/api/v1'
    const {data} = await axios.post('route-plans/', {
        origin_railsystem_code: origin.railsystemCode,
        destination_railsystem_code: destination.railsystemCode,
        origin_station_id: Number(origin.id),
        destination_station_id: Number(destination.id),
        departure_time: departureTime,
        via_station_ids: viaIds.map(Number),
    }, {baseURL})
    return data.itineraries.map(itinerary => toSolution(itinerary, origin, destination))
}
