<template>
    <OverlayView name="RouteSolutionDetailView" @close="handleClose" :manage-by-overlay="false">
        <template v-slot:header-right>
            <div style="display: flex;gap: 10px;justify-content: right; padding-right: 10px;">
                <q-icon name="fas fa-paper-plane" size="24px" @click="useSolution"></q-icon>
                <q-icon name="fa fa-share-alt" size="24px" @click="handleShare"></q-icon>
            </div>
        </template>
        <template v-slot:default>
            <div style="overflow-y: auto;height: 90vh">
                <div ref="solutionDetailRef" v-if="solution && solution.trains"
                     style="background-color: var(--q-background);">
                    <div class="share-header">
                        <img alt="logo image"
                             style="height: 70%;margin-left: 10px;margin-right: 10px;border-radius: 15px;border: 2px solid #dcdcdc;"
                             :src="`${publicPath}icons/metro-go_256x256.png`">
                        <div class="overview-info-wrapper">
                            <div class="dep-arr-station-name-wrapper" style="font-size: 20px;">
                                {{ depInfo?.depStationName }} ~ {{ arrInfo?.arrStationName }}
                            </div>
                            <div class="dep-arr-station-name-wrapper" style="font-size: 16px;">
                                <span>
                                    {{ solution.depTime.format('HH:mm') }}
                                </span>
                                <q-icon name="fa fa-arrow-circle-right"
                                        style="margin-left: 2px;margin-right: 2px;font-size: 14px;"/>
                                <span>
                                    {{ arrInfo.arrTime.format('HH:mm') }}
                                </span>
                                <span style="margin-left: 5px;">
                                    {{ solution.segments ? t('routeTotal') + ' ' + formatRouteDuration(solution.totalTime, t) : Math.round(solution.totalTime / 60) + ' ' + t('time.minute') }}
                                </span>
                            </div>
                            <div>
                                {{ depInfo.depTime.format('YYYY/MM/DD') }}
                                <span v-if="solution.segments"> · {{ t('routeWaiting') }} {{ formatRouteDuration(solution.waitingTime, t) }}</span>
                            </div>
                        </div>
                        <span style="height: 80px;width: 80px;">
                            <canvas id="shareSolutionQRCode"/>
                        </span>
                    </div>
                    <div v-for="(train,index) in segments" :key="index">
                        <div v-if="train.type === 'transfer'" class="q-pa-sm text-center">
                            <q-icon name="fa-solid fa-person-walking"/>
                            {{ train.depStationName }}
                            <span v-if="train.depStationId !== train.arrStationId"> → {{ train.arrStationName }}</span>
                            <span v-if="train.fromLine && train.toLine">
                                · {{ train.fromLine.i18Name || train.fromLine.name }} → {{ train.toLine.i18Name || train.toLine.name }}
                            </span>
                            · {{ train.depTime.format('HH:mm') }}–{{ train.arrTime.format('HH:mm') }}
                            · {{ Math.ceil(train.needTime / 60) }} {{ t('time.minute') }}
                            ({{ train.distance }} {{ t('meterShort') }})
                        </div>
                        <!-- TODO 出站换乘-->
                        <div class="transfer-info-wrapper"
                             v-if="train.outerTransfer">
                        </div>
                        <div v-if="train.type === 'train'" class="train-wrapper">
                            <div class="station-name-wrapper">
                            <span class="station-name auto-scroll-container" style="width: 50%;text-overflow:ellipsis;">
                                <span v-overflow-auto-scroll>{{ train.depStationName }}</span>
                            </span>
                                <span class="first-stop"
                                      v-show="train.isFirstStop">{{ t('departFromThisStation') }}</span>
                                <div class="transfer-info" v-if="train.transfer">
                                    <div style="height: 50%;width: 100%;" class="auto-scroll-container">
                                        <div v-overflow-auto-scroll>
                                            <q-icon name="fa-solid fa-person-walking"/>
                                            <span>
                                           {{ Math.round(train.transfer.needTime / 60) }}
                                            {{ t('time.minute') }} ({{ train.transfer.distance + t('meterShort') }})
                                        </span>
                                        </div>
                                    </div>
                                    <div style="height: 50%;width: 100%;" class="auto-scroll-container">
                                    <span v-overflow-auto-scroll>
                                        {{ t(`transferCategory.${train.transfer.category}`) }}
                                    </span>
                                        <TrainTransferDirector :transfer-info="train.transfer"/>
                                    </div>
                                </div>
                            </div>
                            <div class="through-station-wrapper">
                                <div class="stop-info-wrapper">
                                <span style="top: 0">
                                        {{ train.depTime.format('HH:mm') }}
                                </span>
                                    <span style="top: 25px;font-size: 14px">
                                    {{ Math.ceil(train.arrTime.diff(train.depTime, 's') / 60) }}
                                    {{ t('time.minute') }}
                                </span>
                                    <span style="bottom: 0">
                                        {{ train.arrTime.format('HH:mm') }}
                                </span>
                                </div>

                                <div class="stop-line-wrapper" v-if="train.lines">
                                <span :class="calcLineClass(train,lineIndex)"
                                      :key="lineIndex"
                                      :style="{backgroundColor:line.color, height:calcLineHeight(train,lineIndex)}"
                                      v-for="(line,lineIndex) in train.lines">
                                </span>
                                    <transition-group name="list-view">
                                        <span :key="`stop-info-${index}`" :style="{top:130+index*STOP_ROW_HEIGHT+'px'}"
                                              class="station-circle-wrapper"
                                              v-for="(item,index) in train.stops.slice(1,-1)"
                                              v-show="train.showStopInfo">
                                            <span class="dep-arr-time-wrapper">
                                               <b>{{ item.arr.format('HH:mm') }}</b><br>
                                                <b>{{ item.dep.format('HH:mm') }}</b>
                                            </span>
                                            <span class="station-name-wrapper station-name">
                                                {{ item.stationName }}
                                            </span>
                                            <svg class="normal" height="20px" width="20px"
                                                 xmlns="http://www.w3.org/2000/svg">
                                                <circle cx="10" cy="10" fill="#ffffff" r="5" stroke="#ffffff"/>
                                            </svg>
                                        </span>
                                    </transition-group>
                                </div>

                                <div class="boarding-panel">
                                    <div class="boarding-heading">
                                        <strong class="boarding-lines" :style="{color: train.lines[0]?.color}">
                                            {{ train.lines.map(line => line.i18Name || line.name).join('·') }}
                                        </strong>
                                        <TrainCategory v-if="!solution.segments || train.categories.length"
                                                       :categories="train.categories" :category="train.category"/>
                                    </div>
                                    <i18n-t v-if="train.terminal" keypath="boundFor" tag="div"
                                            scope="global" class="boarding-direction">
                                        <template #terminal>
                                            <strong class="boarding-terminal">{{ train.terminal.stationName }}</strong>
                                        </template>
                                    </i18n-t>
                                    <button v-if="train.stops.length > 2" type="button" class="boarding-stops"
                                            :aria-expanded="!!train.showStopInfo" @click="handleFoldStopInfo(train)">
                                        {{ t('routeStops', {count: train.stops.length - 1}) }}
                                        <q-icon :name="train.showStopInfo ? 'expand_less' : 'expand_more'" size="18px"/>
                                    </button>
                                    <div v-if="train.lessTransferTimeTrains?.length>0"
                                         style="height: 55px; background-color: #e1ebfa; border-radius: 8px;padding: 5px;
                                                border:1px solid #36598f;justify-content: center;">
                                        <div v-for="_t in train.lessTransferTimeTrains.slice(0,2)" :key="_t.id"
                                             class="flex" style="gap: 5px;margin-bottom: 2px;">
                                            <b style="color: var(--q-red)">{{ _t.depStop.dep?.format('HH:mm') }}</b>
                                            <TrainCategory :category="_t.category"/>
                                            <b style="color: var(--q-red)">
                                                <q-icon name="fa-solid fa-arrows-rotate" color="primary"/>
                                                {{ calcTransferTimeText(_t.transferTime) }}
                                            </b>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div class="station-name-wrapper"
                                 v-if="index===segments.length-1||train.outerTransfer||segments[index+1]?.type==='transfer'">
                            <span class="station-name">
                                {{ train.arrStationName }}
                            </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </template>
    </OverlayView>
</template>
<script setup>
import OverlayView from "components/common/OverlayView.vue";
import {useI18n} from "vue-i18n";
import {computed, onMounted, ref} from "vue";
import TrainCategory from "components/TrainCategory.vue";
import TrainTransferDirector from "components/TrainTransferDirector.vue";
import {useQuasar} from "quasar";
import {useRoute} from "vue-router";
import {buildUrl} from "src/utils/url-utils";
import {useStore} from "vuex";
import {saveDomAsImage} from "src/utils/dom-utils";
import QRious from 'qrious'
import {formatRouteDuration} from 'src/utils/time-utils'

const publicPath = process.env.PUBLIC_URL || '/';
const store = useStore()
const route = useRoute()
const $q = useQuasar()
const {t} = useI18n()
const solutionDetailRef = ref(null)
const props = defineProps({
    solution: {
        type: Object,
    }
})
const segments = computed(() => props.solution.segments || props.solution.trains)
const depInfo = computed(() => segments.value[0])
const arrInfo = computed(() => segments.value[segments.value.length - 1])
const STOP_ROW_HEIGHT = 70
const calcLineHeight = (trainInfo, lineIndex) => {
    let initHeight = 140
    const perStopHeight = 70
    const isTransLine = trainInfo.lines.length > 1
    if (trainInfo.showStopInfo) {
        if (!isTransLine) return initHeight + (trainInfo.stops.length - 2) * perStopHeight + 'px'
        const line = trainInfo.lines[lineIndex]
        const intermediate = trainInfo.stops.slice(1, -1).filter(stop => String(stop.lineId) === String(line.id))
        return ((lineIndex === 0 ? initHeight : 0) + intermediate.length * perStopHeight) + 'px'
    } else {
        return isTransLine ? initHeight / 2 + 'px' : initHeight + 'px'
    }
}

const calcLineClass = (trainInfo, lineIndex) => {
    let length = trainInfo.lines.length;
    const isTransLine = length > 1
    if (!isTransLine) return 'line-wrapper normal-line'
    if (lineIndex === 0) return 'line-wrapper first-line'
    else if (lineIndex === length - 1) return 'line-wrapper last-line'
    return 'center-line'
}

const handleShare = () => {
    if (props.solution) {
        const queryParams = route.query
        queryParams.sId = props.solution.id
        const shareUrl = buildUrl('/metro-go', queryParams)
        new QRious({
            element: document.getElementById('shareSolutionQRCode'),
            value: shareUrl.toString(),
            size: 80,
            backgroundAlpha: 0,
            level: 'H',
            foreground: '#ffffff',
        })
        saveDomAsImage(solutionDetailRef.value, 'solution').then(_ => _)
        navigator.clipboard.writeText(shareUrl.toString())
            .then(() => {
                $q.notify.ok(`分享链接已复制🔗`)
            })
            .catch((err) => {
                console.error("Failed to copy text: ", err);
            })
    } else {
        $q.notify.info("请等待方案加载完成")
    }
}
const useSolution = () => {
    if (props.solution) {
        store.commit('application/SET_USING_SOLUTION', props.solution)
        $q.notify.ok('使用方案成功，请至首页查看')
    }
}

const calcTransferTimeText = (seconds) => {
    if (seconds < 60) {
        return seconds + ' ' + t('time.second')
    } else if (seconds % 60 === 0) {
        return `${Math.floor(seconds / 60)} ${t('time.minute')}`
    } else {
        return `${Math.floor(seconds / 60)} ${t('time.minute')} ${Math.floor(seconds % 60)} ${t('time.second')}`
    }
}

const handleFoldStopInfo = (train) => {
    train.showStopInfo = !train.showStopInfo;
}
onMounted(() => {
    console.log('RouteSolutionDetailView.vue mounted', props.solution)
})
const emit = defineEmits(['close'])
const handleClose = () => {
    emit('close')
}
</script>
<style scoped>
.boarding-panel {
    flex: 1;
    min-width: 0;
    max-width: 260px;
    align-self: flex-start;
    margin: 6px 12px 0 2px;
    color: var(--q-normal);
}

.boarding-heading, .boarding-stops {
    display: flex;
    align-items: center;
    gap: 6px;
}
.boarding-heading { flex-wrap: wrap; }

.boarding-lines {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.3;
}

.boarding-direction {
    margin-top: 4px;
    font-size: 13px;
    line-height: 1.5;
    color: var(--q-grey);
}

.boarding-terminal {
    font-size: 16px;
    font-weight: 600;
    color: var(--q-normal);
}

.boarding-stops {
    width: 100%;
    justify-content: space-between;
    min-height: 36px;
    margin-top: 5px;
    padding: 0 3px;
    border: 0;
    border-top: 1px solid var(--q-grey-2);
    background: transparent;
    color: var(--q-grey);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
}

.train-wrapper .station-name-wrapper {
    width: 90%;
    margin: 0 auto;
    display: flex;
    height: 50px;
    border-bottom: 1px solid #cecdcd;
    border-top: 1px solid #cecdcd;
    position: relative;
}

.train-wrapper .station-name-wrapper {
    .transfer-info {
        position: absolute;
        right: 0;
        align-self: center;
        width: 40%;
        height: 100%;
        font-size: 16px;
        color: var(--q-normal);
    }

    .transfer-info div {
        height: 50%;
        text-align: right;
    }
}

.transfer-info-wrapper {
    width: 90%;
    margin: 0 auto;
    display: flex;
    height: 80px;
    border-top: 1px solid #cdcdcd;
}

.train-wrapper .station-name-wrapper .station-name {
    position: absolute;
    left: 80px;
    text-align: left;
    display: block;
    font-weight: bold;
    white-space: nowrap;
    font-size: 24px;
    color: #656f8c;
    align-self: center;
}

.train-wrapper .station-name-wrapper .first-stop {
    height: 20px;
    font-size: 12px;
    line-height: 20px;
    width: 60px;
    margin-left: 10px;
    margin-right: 10px;
    border-radius: 10px;
    color: #ffffff;
    text-align: center;
    background-color: var(--q-primary);
    align-self: center;
}

.normal-line {
    border-radius: 5px;
}

.first-line {
    border-top-right-radius: 5px;
    border-top-left-radius: 5px;
}

.last-line {
    border-bottom-right-radius: 5px;
    border-bottom-left-radius: 5px;
}

.center-line {
    border-radius: 0;
}

.through-station-wrapper {
    margin: 0 auto;
    display: flex;
}


.stop-info-wrapper {
    height: inherit;
    display: inline-block;
    width: 80px;
    position: relative;
}

.stop-info-wrapper > span {
    position: absolute;
    font-size: 20px;
    width: 100%;
    text-align: right;
    color: var(--q-primary);
    font-weight: bold;
}

.stop-line-wrapper {
    height: 100%;
    display: inline-block;
    width: 40px;
    position: relative;
}

.stop-line-wrapper .line-wrapper {
    width: 10px;
    min-height: 70px;
    display: block;
    margin: 0 auto;
    transition: all .5s;
}

.stop-line-wrapper .station-circle-wrapper {
    display: block;
    position: absolute;
    z-index: 25;
    width: 100%;
    text-align: center;
    top: 0;
}

.station-circle-wrapper .dep-arr-time-wrapper {
    position: absolute;
    left: -40px;
    top: -10px;
    color: var(--q-grey-3);
}

.station-circle-wrapper .station-name-wrapper {
    position: absolute;
    left: 40px;
    font-weight: normal;
    font-size: 18px;
    width: 100px;
    text-align: left;
    color: var(--q-grey-3);
    border: 0;
}

.list-view-enter-active {
    animation: stop-info-view-transition .5s;
}

.list-view-leave-active {
    animation: stop-info-view-transition .5s reverse;
}

@keyframes stop-info-view-transition {
    from {
        transform: translateY(100vh);
    }
    to {
        transform: translateY(0);
    }
}

.share-header {
    width: 100%;
    height: 100px;
    background-color: var(--q-primary);
    align-items: center;
    position: relative;
    display: flex;
}

.share-header .overview-info-wrapper {
    color: #ffffff;
    font-size: 14px;
    height: 80%;
    width: 60%;
    overflow: hidden;
}

.dep-arr-station-name-wrapper {
    font-weight: bold;
    color: #ffffff;
}


</style>
