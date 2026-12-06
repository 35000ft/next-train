"""Check the Vue client's shared-link and platform API contract with its installed Vite runtime."""

import json
import subprocess
from pathlib import Path


def test_shared_route_sends_ordered_via_stations_to_platform():
    script = """
        const {createServer} = require('vite')
        const axios = require('axios')
        async function run() {
            const vite = await createServer({configFile: false, server: {middlewareMode: 'ssr'}})
            try {
                const {metroGoConfigFromQuery} = await vite.ssrLoadModule('/src/utils/url-utils.js')
                const {fetchRoutePlans} = await vite.ssrLoadModule('/src/apis/nmtr-platform.js')
                const departure = '2026-12-06T23:58:00+08:00'
                const query = metroGoConfigFromQuery({
                    fromMainId: '10', toMainId: '50', viaIds: '30,20', depTime: departure,
                })
                let request
                const itineraries = []
                axios.defaults.adapter = async config => {
                    request = {url: axios.getUri(config), body: JSON.parse(config.data)}
                    return {data: {itineraries}, status: 200, headers: {}, config}
                }
                const station = id => ({id, railsystemCode: 'NJMTR'})
                const fetchPlans = () => fetchRoutePlans(
                    station(query.from), station(query.to), departure, query.viaIds
                )
                const empty = await fetchPlans()
                const arrival = '2026-12-07T00:10:00+08:00'
                const stop = (id, at) => ({
                    station_id: id, station_name: String(id), line_id: 1,
                    arrival_time: at, departure_time: at,
                })
                itineraries.push({transfer_count: 1, walking_distance_m: 85, segments: [
                    {type: 'train', train_id: 7, from_station_id: 10, to_station_id: 20,
                     departure_time: departure, arrival_time: arrival, line_station_ids: [1, 2],
                     stops: [stop(10, departure), stop(20, arrival)]},
                    {type: 'transfer', from_station_id: 20, to_station_id: 50, stops: [],
                     departure_time: arrival, arrival_time: '2026-12-07T00:13:00+08:00',
                     walking_distance_m: 85, duration_sec: 180, line_station_ids: [2, 3]},
                ]})
                const [plan] = await fetchPlans()
                console.log(JSON.stringify({
                    request, empty, time: plan.totalTime, transferCount: plan.transferTimes,
                    walk: plan.walkDistance, arrival: plan.arrTime.format('YYYY-MM-DD HH:mm'),
                    trains: plan.trains.map(train => train.id),
                    segments: plan.segments.map(segment => segment.type),
                }))
            } finally {
                await vite.close()
            }
        }
        run().catch(err => { console.error(err); process.exitCode = 1 })
    """
    output = subprocess.check_output(
        ["node", "-e", script], cwd=Path(__file__).resolve().parents[1], text=True, timeout=30,
    )
    result = json.loads(output.strip().splitlines()[-1])
    assert result["empty"] == []
    assert result["time"] == 15 * 60
    assert result["transferCount"] == 1
    assert result["walk"] == 85
    assert result["arrival"] == "2026-12-07 00:13"
    assert result["trains"] == [7]
    assert result["segments"] == ["train", "transfer"]
    assert result["request"]["url"].endswith("/route-plans/")
    assert result["request"]["body"] == {
        "origin_railsystem_code": "NJMTR",
        "destination_railsystem_code": "NJMTR",
        "origin_station_id": 10,
        "destination_station_id": 50,
        "departure_time": "2026-12-06T23:58:00+08:00",
        "via_station_ids": [30, 20],
    }
