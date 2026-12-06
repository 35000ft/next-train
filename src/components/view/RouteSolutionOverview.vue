<template>
    <OverlayView name="RouteSolutionOverview" v-show="!currentSolution">
        <template v-slot:header-center>
            <div style="width: 50vw;max-width: 300px;margin:0 auto;" class="auto-scroll-container">
                <div v-if="departStation&&arrivalStation" v-overflow-auto-scroll style="text-align: center;">
                    <span style="margin-right: 10px;">{{ departStation.name }}</span>
                    <q-icon name="fa fa-arrow-circle-right"/>
                    <span style="margin-left: 10px;">{{ arrivalStation.name }}</span>
                </div>
            </div>
        </template>
        <template v-slot:header-right>
            <div style="display: flex;gap: 10px;justify-content: right; padding-right: 10px;">
                <q-icon name="fa fa-share-alt" size="24px" @click="handleShare"/>
            </div>
        </template>
        <template v-slot:default>
            <div>
                <div style="height: 10px;"></div>
                <div v-for="solution in solutions" :key="solution.id">
                    <OneSolutionOverview :solution="solution" @select="handleShowSolutionDetail"/>
                </div>
                <div v-if="loading">
                    <q-skeleton height="80px" style="margin-bottom: 2px;"/>
                    <q-skeleton height="80px" style="margin-bottom: 2px;"/>
                    <q-skeleton height="80px" style="margin-bottom: 2px;"/>
                </div>
                <div v-if="!loading&&solutions.length===0" style="display: flex;justify-content: center;">
                    <h4>{{ queryError || '暂无可用方案' }}</h4>
                </div>
            </div>
        </template>
    </OverlayView>

    <transition name="right-in-right-out">
        <div v-if="currentSolution&&showDetail">
            <RouteSolutionDetailView :solution="currentSolution" @close="handleCloseDetail"/>
        </div>
    </transition>
</template>
<script setup>
import OverlayView from "components/common/OverlayView.vue";
import {onMounted, ref} from "vue";
import {useRoute} from "vue-router";
import {planRoute, planShortestSolution} from "src/utils/route-plan";
import {diff, toDayjs} from "src/utils/time-utils";
import {fetchRoutePlans} from "src/apis/nmtr-platform";
import {fetchStationSchedule} from "src/apis/reailtime";
import {useStore} from "vuex";
import {useQuasar} from "quasar";
import OneSolutionOverview from "components/view/OneSolutionOverview.vue";
import RouteSolutionDetailView from "components/view/RouteSolutionDetailView.vue";
import {tagSolutions} from "src/models/RouteSolution";
import _ from "lodash";
import dayjs from "dayjs";

const showDetail = ref(false)
const handleCloseDetail = () => {
    showDetail.value = false
    setTimeout(() => {
        currentSolution.value = null
    }, 400)
}
const loading = ref(true)
const queryError = ref('')
const currentSolution = ref(null)
const route = useRoute()
const departStation = ref(null)
const arrivalStation = ref(null)

const store = useStore()
const $q = useQuasar()
const solutions = ref([])

onMounted(() => {
    const params = _.clone(store.getters['application/solutionOverviewParams'])
    const sId = route.query.sId
    if (params && sId) {
        params.sId = sId
    }
    if (params) {
        init(params)
    }
})

async function init(params) {
    const {fromMainId, toMainId, viaIds} = params
    if (!fromMainId || !toMainId) {
        queryError.value = '请先选择出发车站和到达车站'
        loading.value = false
        return
    }
    const via = (viaIds && viaIds.split(',')) || []
    loading.value = true
    const lines = new Map()
    const oneSolutionCb = async (solution) => {
        if (!solution || !solution.id) return
        for (const train of solution.trains) {
            if (train.type !== 'train' || train.lines) continue
            const promises = [...new Set(train.stops.map(it => it.lineId))].map(lineId => {
                if (!lines.has(lineId)) {
                    lines.set(lineId, store.dispatch('railsystem/getLine', {lineId}))
                }
                return lines.get(lineId)
            })
            train.lines = await Promise.all(promises)
        }
        if (solutions.value.findIndex(it => it?.id === solution.id) !== -1) {
            return
        }

        let tempSolutions = [...solutions.value, solution]
        tempSolutions = tempSolutions.sort((o1, o2) => {
            const arrCompare = diff(o1.arrTime, o2.arrTime)
            const transferTimesCompare = o1.transferTimes - o2.transferTimes
            if (arrCompare === 0) {
                if (transferTimesCompare !== 0) {
                    return transferTimesCompare
                }
                return diff(o2.depTime, o1.depTime)
            } else {
                return arrCompare
            }
        })

        // 查看分享的方案详情
        if (params.sId && !currentSolution.value) {
            const trainIds = solution.trains.map(train => train.trainInfo.id).join('-')
            const platformIds = solution.segments && solution.trains.map(train => train.id).join('-')
            if (solution.id === params.sId || trainIds === params.sId || platformIds === params.sId) {
                handleShowSolutionDetail(solution)
            }
        }

        const index = tempSolutions.findIndex(it => it.id === solution.id)
        solutions.value.splice(index, 0, solution)
    }
    try {
        const [origin, destination] = await Promise.all([fromMainId, toMainId].map(stationId =>
            store.dispatch('railsystem/getStation', {stationId})
        ))
        departStation.value = origin
        arrivalStation.value = destination
        const system = await store.dispatch('railsystem/getRailSystem', {code: origin.railsystemCode})
        if (system.extra?.isThirdParty) {
            const depTime = toDayjs(params.depTime?.substring(0, 19), origin.timezone) || dayjs()
            await loadThirdPartySolutions(origin.railsystemCode, fromMainId, toMainId, via, depTime, oneSolutionCb)
        } else {
            const departureTime = params.depTime || dayjs().format()
            const getLines = () => store.dispatch('railsystem/getRailsystemLines', {railsystemCode: origin.railsystemCode})
            const plans = await fetchRoutePlans(origin, destination, departureTime, via, getLines, fetchStationSchedule)
            await Promise.all(plans.map(oneSolutionCb))
        }
        if (solutions.value.length) tagSolutions([...solutions.value])
        $q.notify.ok('全部方案已加载完成')
    } catch (err) {
        console.error('Metro Go route query failed', err)
        queryError.value = '出行方案查询失败'
        $q.notify.error(queryError.value)
    } finally {
        loading.value = false
    }
}

async function loadThirdPartySolutions(code, fromMainId, toMainId, via, depTime, onSolution) {
    const trainGetter = ({stationId, lineId, depTime}) =>
        store.dispatch('realtime/fetchStationTrainAtTime', {stationId, lineId, depTime})
    const transferInfoGetter = ({fromId, fromPlatform, toId, toPlatform, fromMainId}) => {
        return store.dispatch('railsystem/getTransferInfo', {
            fromId,
            fromPlatform,
            toId,
            toPlatform,
            fromMainId,
        })
    }
    const graph = await store.dispatch('railsystem/getRailSystemGraph', {code})
    if (via.length === 0) {
        await planRoute(graph, fromMainId, toMainId, trainGetter, transferInfoGetter, depTime, onSolution)
    } else {
        await planShortestSolution(graph, fromMainId, toMainId, via, trainGetter, transferInfoGetter, depTime, onSolution)
    }
}

const handleShare = () => {
    const shareUrl = window.location.href
    navigator.clipboard.writeText(shareUrl)
        .then(() => {
            $q.notify.ok(`分享链接已复制🔗`)
        })
        .catch((err) => {
            console.error("Failed to copy text: ", err);
        })
}

const handleShowSolutionDetail = (_solution) => {
    currentSolution.value = _solution
    showDetail.value = true
}

</script>

<style scoped>

</style>
