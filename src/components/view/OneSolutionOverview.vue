<template>
    <div style="padding-left: 10px;padding-right: 10px;padding-bottom: 10px;" @click="handleClick">
        <q-card style="min-height:93px;padding: 5px;background-color: var(--q-background-grey-2);">
            <div class="solution-title">
                <span class="wrap-over-float-text" style="background-color: var(--q-green);">
                    {{ solution.segments ? solution.depTime.format('HH:mm') : toLocalDatetime(solution.depTime, solution.depTimezone, 'HH:mm') }}
                </span>
                <span class="wrap-over-float-text">{{ totalTime }}</span>
                <span class="wrap-over-float-text" style="background-color: var(--q-red);">
                    {{ solution.segments ? solution.arrTime.format('HH:mm') : toLocalDatetime(solution.arrTime, solution.arrTimezone, 'HH:mm') }}
                </span>
            </div>
            <div style="height: 10px;"></div>
            <div class="solution-content">
                <div v-if="trains">
                      <span v-for="(train,index) in trains" :key="index">
                          <span v-if="index>0 && trains[index-1].arrStationName!==train.depStationName">
                              {{ train.depStationName }}
                          </span>
                          <template v-for="(line, i) in train.lines" :key="i">
                              <span v-if="i">·</span>
                              <LineIcon :line="line"/>
                          </template>
                          <span v-if="train.categories?.length" class="route-category"><TrainCategory :categories="train.categories"/></span>
                          <span v-if="index<trains.length-1"
                                style="margin-left: 4px;margin-right: 4px;">
                              {{ train.arrStationName }}
                          </span>
                      </span>
                </div>
            </div>
            <div style="height: 3px;"></div>
            <div class="transfer-times">
                <span v-if="solution.segments" class="q-mr-sm">
                    {{ t('routeWaiting') }} {{ formatRouteDuration(solution.waitingTime, t) }}
                </span>
                <span v-if="solution.segments && !solution.transferTimes" class="q-mr-sm">
                    {{ t('solutionTags.NO_TRANSFER') }}
                </span>
                <span v-if="solution.transferTimes>0"
                      style="margin-right: 5px;">
                    {{ t('transferTimes').replace('$times', solution.transferTimes) }}
                </span>

                <span v-show="solution.transferTimes>0" style="margin-right: 4px;">
                    <q-icon name="fa-solid fa-person-walking"/>
                    {{ solution.walkDistance }} {{ t('meterShort') }}
                </span>

                <span v-for="tag in tags" :key="tag.code" :style="{backgroundColor:tag.color}"
                      class="tag-text">
                    {{ t(`solutionTags.${tag.code}`) }}
                </span>
            </div>
        </q-card>
    </div>
</template>
<script setup>
import {computed} from "vue";
import {diff, formatRouteDuration, toLocalDatetime} from "src/utils/time-utils";
import {useI18n} from "vue-i18n";
import LineIcon from "components/LineIcon.vue";
import TrainCategory from "components/TrainCategory.vue";


const {t} = useI18n()
const props = defineProps({
    solution: {
        type: Object,
    }
})
const trains = computed(() => props.solution.trains)
const tags = computed(() => props.solution.tags?.filter(
    tag => !props.solution.segments || tag.code !== 'NO_TRANSFER'))
const totalTime = computed(() => {
    if (props.solution) {
        if (props.solution.segments) return t('routeTotal') + ' ' + formatRouteDuration(props.solution.totalTime, t)
        const {depTime, arrTime, distance} = props.solution
        const minutes = diff(arrTime, depTime, 'minute')
        const duration = `${minutes} ${t('time.minute')}`
        return Number.isFinite(distance) ? `${duration} ${(distance / 1000).toFixed(1)} ${t('kilometer')}` : duration
    } else {
        return '--'
    }
})
const emit = defineEmits(['select'])
const handleClick = () => {
    emit('select', props.solution)
}
</script>

<style scoped>
.solution-title {
    min-height: 20px;
    font-size: 16px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-around;
    align-content: center;
    font-family: "Helvetica Neue", Helvetica, "Lucida Grande", Arial, "Hiragino Sans GB", "Microsoft Yahei", "WenQuanYi Micro Hei", sans-serif;
}

.wrap-over-float-text {
    border-radius: 5px;
    color: white;
    background-color: var(--q-primary-d);
    padding-left: 6px;
    padding-right: 6px;
}

.solution-content {
    height: 30px;
    overflow-x: auto;
    white-space: nowrap;
    font-family: "Helvetica Neue", Helvetica, "Lucida Grande", Arial, "Hiragino Sans GB", "Microsoft Yahei", "WenQuanYi Micro Hei", sans-serif;
}
.route-category { display: inline-flex; margin-left: 4px; vertical-align: middle; }

.tag-text {
    color: white;
    background-color: var(--q-primary);
    border-radius: 3px;
    padding: 1px 5px;
    margin-right: 3px;
}

.transfer-times {
    color: var(--q-normal);
}
</style>
