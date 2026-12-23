"""Check the Vue client's shared-link and platform API contract with its installed Vite runtime."""

import json
import subprocess
from pathlib import Path

import pytest


@pytest.fixture(scope="module")
def route_results():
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
                const catalogue = [
                    {id: 'byDnUW', realId: '1', name: 'Line 1', color: '#009ACE'},
                    {id: 'encoded10', realId: '10', name: 'Line 10', color: '#ccc'},
                ]
                const fetchPlans = (lines = catalogue) => fetchRoutePlans(
                    station(query.from), station(query.to), departure, query.viaIds, () => lines,
                    async () => ({
                        stationMap: {80: {name: '北站'}, 90: {name: '机场'}},
                        schedules: [{
                            80: [['encoded-local', 86280, ['LOCAL']]],
                            90: [['encoded-express', 86580, ['EXPRESS']]],
                        }],
                    }),
                )
                const empty = await fetchPlans()
                const arrival = '2026-12-07T00:10:00+08:00'
                const stop = (id, at) => ({
                    station_id: id, station_name: String(id), line_id: 1,
                    arrival_time: at, departure_time: at,
                })
                const path = [
                    {line_station_id: 1, station_id: 10, line_id: 1},
                    {line_station_id: 2, station_id: 20, line_id: 1},
                    {line_station_id: 3, station_id: 20, line_id: 10},
                    {line_station_id: 4, station_id: 50, line_id: 10},
                ]
                itineraries.push({
                    departure_time: departure, arrival_time: '2026-12-07T00:13:00+08:00',
                    physical_path: path,
                    total_duration_sec: 900, waiting_time_sec: 0,
                    transfer_count: 1, walking_distance_m: 85, segments: [
                    {type: 'train', train_id: 7, from_station_id: 10, to_station_id: 20,
                     departure_time: departure, arrival_time: arrival, line_station_ids: [1, 2],
                     stops: [stop(10, departure), stop(20, arrival)]},
                    {type: 'transfer', from_station_id: 20, to_station_id: 50, stops: [],
                     departure_time: arrival, arrival_time: '2026-12-07T00:13:00+08:00',
                     line_id: 1, to_line_id: 10, walking_distance_m: 85, duration_sec: 180,
                     line_station_ids: [2, 3]},
                ]})
                const [plan] = await fetchPlans()
                // A plan can start with a walk before boarding, as at Andemen.
                const walk = {...itineraries[0].segments[1], from_station_id: 10, to_station_id: 10,
                    line_id: 10, to_line_id: 1, departure_time: departure,
                    arrival_time: '2026-12-07T00:01:00+08:00'}
                const ride = {...itineraries[0].segments[0],
                    departure_time: '2026-12-07T00:03:00+08:00'}
                itineraries.splice(0, 1, {
                    departure_time: ride.departure_time, arrival_time: arrival,
                    physical_path: path,
                    total_duration_sec: 720, waiting_time_sec: 120, transfer_count: 1,
                    walking_distance_m: 85, segments: [walk, ride]})
                const [leadingWalk] = await fetchPlans()
                const [withoutNames] = await fetchPlans([])
                const transfer = leadingWalk.segments[0]
                const throughRide = {...ride, to_station_id: 50, line_station_ids: [1, 2, 3, 4],
                    stops: [...ride.stops, {...stop(50, arrival), line_id: 10}]}
                itineraries[0] = {...itineraries[0], transfer_count: 0, segments: [throughRide]}
                const [through] = await fetchPlans()
                console.log(JSON.stringify({
                    request, empty, time: plan.totalTime, transferCount: plan.transferTimes,
                    walk: plan.walkDistance, arrival: plan.arrTime.format('YYYY-MM-DD HH:mm'),
                    trains: plan.trains.map(train => train.id),
                    segments: plan.segments.map(segment => segment.type),
                    localCategory: plan.trains[0].categories,
                    overnightCategory: leadingWalk.trains[0].categories,
                    throughLines: through.trains[0].lines.map(line => line.name),
                    boardingLines: leadingWalk.trains[0].lines.map(line => line.name),
                    localTerminal: plan.trains[0].terminal,
                    throughTerminal: through.segments[0].terminal,
                    leadingWalk: {
                        board: leadingWalk.depTime.format('HH:mm'), total: leadingWalk.totalTime,
                        waiting: leadingWalk.waitingTime, line: leadingWalk.trains[0].lines[0],
                        transfer: [transfer.fromLine.name, transfer.toLine.name],
                        withoutNames: withoutNames.trains[0].lines[0].name,
                    },
                }))
            } finally {
                await vite.close()
            }
        }
        run().catch(err => { console.error(err); process.exitCode = 1 })
    """
    output = subprocess.check_output(
        ["node", "-e", script], cwd=Path(__file__).resolve().parents[1],
        encoding="utf-8", timeout=30,
    )
    return json.loads(output.strip().splitlines()[-1])


def test_shared_route_sends_ordered_via_stations_to_platform(route_results):
    result = route_results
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


def test_platform_lines_use_real_id_and_duration_includes_waiting(route_results):
    assert route_results["leadingWalk"] == {
        "board": "00:03",
        "total": 720,
        "waiting": 120,
        "line": {"id": "1", "name": "Line 1", "color": "#009ACE"},
        "transfer": ["Line 10", "Line 1"],
        "withoutNames": "#1",
    }


def test_only_line_changes_on_the_same_train_are_through_services(route_results):
    assert route_results["throughLines"] == ["Line 1", "Line 10"]
    assert route_results["boardingLines"] == ["Line 1"]


def test_displays_local_and_express_types_from_the_station_timetable(route_results):
    assert route_results["localCategory"] == ["LOCAL"]
    assert route_results["overnightCategory"] == ["EXPRESS"]


def test_boarding_direction_uses_the_train_terminal_beyond_the_alighting_stop(route_results):
    assert route_results["localTerminal"] == {"stationId": "80", "stationName": "北站"}
    assert route_results["throughTerminal"] == {"stationId": "90", "stationName": "机场"}
