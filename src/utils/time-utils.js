import dayjs, {Dayjs} from "dayjs";
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import isoWeek from 'dayjs/plugin/isoWeek';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import {localHostList} from "@quasar/app-vite/lib/helpers/net";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isoWeek);
dayjs.extend(localizedFormat);
export const TIME_FORMATS = {
    DEFAULT: "YYYY-MM-DD HH:mm:ss",
    HMS: "HH:mm:ss",
    HM: "HH:mm",
    DATE: "YYYY-MM-DD"
}
const isArithmeticSequence = (arr) => {
    // 1. 排序数组
    arr.sort((a, b) => a - b);
    // 2. 检查是否是等差数列，差值为 1
    for (let i = 1; i < arr.length; i++) {
        if (arr[i] - arr[i - 1] !== 1) {
            return false; // 如果相邻元素差值不是 1，返回 false
        }
    }
    return true; // 如果差值都为 1，返回 true
};

/**
 *
 * @param {[{String}]} weekdays 星期几 [1,2,3]=>周一 ~ 周三
 * @returns {*|string}
 */
export function formatWeekday(weekdays) {
    const today = dayjs(); // 获取今天的日期
    const startOfWeek = today.startOf('week');
    const weekDates = [];
    for (let i = 0; i < 7; i++) {
        weekDates.push(startOfWeek.add(i, 'day').format('ddd'));
    }
    if (weekdays.length === 1) {
        return weekDates[weekdays[0] - 1]
    }
    weekdays = weekdays.sort((a, b) => a - b)
    if (weekdays.length > 2 && isArithmeticSequence(weekdays)) {
        return weekDates[weekdays[0] - 1] + ' ~ ' + weekDates[weekdays.slice(-1)[0] - 1]
    } else {
        return weekdays.map(it => weekDates[it - 1]).join(',')
    }
}

export function getWeekdays(lang) {
    const today = dayjs(); // 获取今天的日期
    const startOfWeek = today.startOf('isoWeek');
    const weekDates = [];
    for (let i = 0; i < 7; i++) {
        weekDates.push(startOfWeek.add(i, 'day').format('ddd'));
    }
    if (lang.startsWith('zh')) {
        return weekDates.map(it => it.at(it.length - 1))
    }
    return weekDates
}

export function getToday(timezone) {
    return getNowByTimezone(timezone).format(TIME_FORMATS.DATE)
}

/**
 *
 * @param {String}_timezone String like "+0800"
 * @return {dayjs.Dayjs}
 */
export function getNowByTimezone(_timezone) {
    return toDayjs(dayjs(), _timezone)
}

export function isAfterNow(_date, timezone) {
    const diff = diffFromNow(_date, 'second', timezone)
    return diff > 0
}

export function isBeforeNow(_date, timezone) {
    return !isAfterNow(_date, timezone)
}

/**
 *
 * @param {String} _date
 * @return {boolean}
 */
export function hasTimezone(_date) {
    const timezonePattern = /([+-]\d{2}:\d{2})$/;
    return timezonePattern.test(_date)
}


/**
 *
 * @param d1
 * @param d2
 * @param unit
 * @return {number}
 */
export function diff(d1, d2, unit = 'second') {
    const d1UTC = dayjs(d1).utc()
    const d2UTC = dayjs(d2).utc()
    return d1UTC.diff(d2UTC, unit);
}

export function parseTimezoneOffset(offset) {
    // 匹配时区偏移字符串（例如 +0800, -0500）
    const match = offset.match(/^([+-])(\d{2}):?(\d{2})$/);

    if (match) {
        const sign = match[1]; // + 或 -
        const hours = parseInt(match[2], 10); // 2位小时
        const minutes = parseInt(match[3], 10); // 2位分钟

        // 计算总偏移量，单位为分钟
        let totalMinutes = hours * 60 + minutes;

        // 如果是负偏移，转为负数
        if (sign === '-') {
            totalMinutes = -totalMinutes;
        }
        return totalMinutes
    } else {
        console.warn('Invalid timezone offset format. Use +hhmm or -hhmm');
        return 0
    }
}

export function diffFromNow(d1, unit = 'second', timezone = 'UTC') {
    let now = dayjs().utc()
    if (!timezone) {
        d1 = dayjs(d1).utc()
    } else {
        if (hasTimezone(d1)) {
            d1 = toDayjs(d1)
        } else {
            d1 = toDayjs(d1, timezone)
        }
    }
    return diff(d1, now, unit)
}


export function diffFromNowFormatted(diffSeconds, {$hour, $minute, $second}, format = null) {
    diffSeconds = Math.abs(diffSeconds)
    const hours = Math.floor(diffSeconds / 3600)
    const minutes = Math.floor((diffSeconds / 60) % 60)
    const seconds = diffSeconds % 60
    const remainTime = {
        hours, minutes, seconds, totalSeconds: diffSeconds
    }
    if (format) {
        if (format === 'hm') {
            let tempMin = minutes
            if (seconds > 30 && minutes < 59) {
                tempMin += 1
            }
            remainTime.str = (remainTime.hours > 0 ? `${remainTime.hours}${$hour} ` : '')
                + `${tempMin}${$minute}`
        }
    } else {
        remainTime.str = (remainTime.hours > 0 ? `${remainTime.hours}${$hour} ` : '')
            + (remainTime.minutes > 0 ? `${remainTime.minutes}${$minute} ` : '')
            + (remainTime.seconds > 0 ? `${remainTime.seconds}${$second}` : '')
    }
    return remainTime
}


/**
 * 对给定的秒数四舍五入为分钟
 * @example 179->3 69->1
 * @param seconds {Number} 秒数
 * @returns {number} 分钟
 */
export function fixedMins(seconds) {
    let result
    if (seconds % 60 >= 30) {
        result = Math.ceil(seconds / 60)
    } else {
        result = Math.floor(seconds / 60)
    }
    return result
}

export function formatRouteDuration(seconds, t) {
    const minutes = Math.floor(seconds / 60)
    const remainder = seconds % 60
    return [
        minutes && `${minutes} ${t('time.minute')}`,
        (remainder || !minutes) && `${remainder} ${t('time.second')}`,
    ].filter(Boolean).join(' ')
}

/**
 *
 * @param _date {Date|String|dayjs.Dayjs}
 * @param {String?}timezone Timezone and time offset are supported, like "Asia/Shanghai", "+08:00"
 * @returns {dayjs.Dayjs|null}
 */
export function toDayjs(_date, timezone = null) {
    if (!_date) {
        console.warn(`${_date} cannot be null`)
        return null
    }
    if (typeof _date === "string") {
        if (hasTimezone(_date)) {
            return dayjs(_date)
        }
        if (timezone) {
            if (isDate(_date)) {
                _date = _date + ' 00:00:00'
            }
            if (timezone.startsWith('+') || timezone.startsWith('-') || timezone === '00:00') {
                if (isDate(_date)) {
                    return dayjs(_date + ' 00:00:00' + timezone)
                }
                return dayjs(_date + timezone)
            } else {
                try {
                    // 使用 Intl.DateTimeFormat 检查时区字符串是否合法
                    new Intl.DateTimeFormat('en-US', {timeZone: timezone});
                } catch (e) {
                    throw new Error("Timezone string is invalid:" + timezone)
                }
                return dayjs.tz(_date, timezone)
            }
        }
        return dayjs(_date)
    }

    if (_date instanceof Date) {
        return dayjs(_date)
    }
    if (dayjs.isDayjs(_date)) {
        return _date
    }
    console.warn(`${_date} is neither not string, nor Date, Dayjs!`)
    return null
}

function isDate(str) {
    if (!str) return false
    // 只匹配 YYYY-MM-DD 或 YYYY/MM/DD
    const dateRegex = /^\d{4}[-/]\d{2}[-/]\d{2}$/
    if (!dateRegex.test(str)) return false
    return dayjs(str).isValid()
}

/**
 *
 * @param _date 2024-01-01
 * @param seconds 65400
 * @param timezone +08:00
 */
export function toDayjsBySecondsOfDay(_date, seconds, timezone) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    return toDayjs(`${_date}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`, timezone)
}

/**
 *
 * @param {Date} _date
 * @return {string}
 */
export function date2StringWithTimezone(_date) {
    if (typeof _date === "string") {
        _date = dayjs(_date).toDate()
    }
    const offset = -_date.getTimezoneOffset()
    const sign = offset >= 0 ? '+' : '-'
    const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0')
    const minutes = String(Math.abs(offset) % 60).padStart(2, '0')

    let _dayjsDate = toDayjs(_date)
    _dayjsDate = _dayjsDate.add(Number(hours), 'hours').add(Number(minutes), 'minutes')
    return _dayjsDate.toDate().toISOString().slice(0, -1) + `${sign}${hours}:${minutes}`
}

/**
 * 格式化时间为 HH:MM，并对秒数四舍五入
 *
 * @param {dayjs.Dayjs|String} _date
 * @returns {string} 格式化后的时间字符串
 */
export function formatToHHMM(_date) {
    _date = toDayjs(_date)

    // 获取小时和分钟
    let hours = _date.hour();
    let minutes = _date.minute();
    const seconds = _date.second();

    // 对秒数四舍五入，如果>=30秒则分钟+1
    if (seconds >= 30) {
        minutes += 1;
    }

    // 处理分钟溢出情况
    if (minutes === 60) {
        minutes = 0;
        hours += 1;
    }

    // 格式化为 HH:MM
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function secondsToHHMM(secondsOfDay) {
    secondsOfDay = secondsOfDay % 86400; // 限制在一天内
    let totalMinutes = Math.round(secondsOfDay / 60); // 秒四舍五入成分钟
    let hours = Math.floor(totalMinutes / 60);
    let minutes = totalMinutes % 60;

    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    return `${hh}:${mm}`;
}

function timeStringToMinutes(timeStr) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
}

export function toLocalDatetime(_time, timezone, format = 'YYYY-MM-DDTHH:mm:ss') {
    if (hasTimezone(_time)) {
        return dayjs(_time).utcOffset(parseTimezoneOffset(timezone)).format(format)
    }
    if (typeof _time === "string") {
        return toDayjs(_time, timezone).format(format)
    }
    if (dayjs.isDayjs(_time)) {
        const timeStr = _time.format('YYYY-MM-DDTHH:mm:ss')
        return toDayjs(timeStr, timezone).format(format)
    }
    console.warn('Error parse to locale datetime:', _time, timezone)
    return null
}

/**
 *
 * @param {String} fromTime 15:23
 * @param  {String}toTime 23:23
 * @param  {[Number]}period 1,2,3,...,7
 */
export function parseTimeRule2NumberLine({fromTime, toTime, period}) {
    const fromTimeMin = timeStringToMinutes(fromTime)
    let toTimeMin = timeStringToMinutes(toTime)
    if (toTimeMin < fromTimeMin) toTimeMin += 60 * 24
    const result = []
    const weekMaxMin = 24 * 7 * 60
    for (const weekday of period) {
        const offset = (weekday - 1) * 60 * 24
        const tempFromMin = fromTimeMin + offset
        const tempToMin = toTimeMin + offset
        if (tempToMin < weekMaxMin) {
            result.push([tempFromMin, tempToMin])
        } else {
            // 周日的时间溢出到周一的情况 如周日 起始时间23:00 截至时间01:00(周一)
            result.push([tempFromMin, weekMaxMin])
            result.push([0, tempToMin - weekMaxMin])
        }
    }
    return result
}

export function getOffsetMinSinceMonday(timezone) {
    const now = getNowByTimezone(timezone);
    const mondayStart = now.startOf('isoWeek')
    return now.diff(mondayStart, 'minute')
}

/**
 *  [[0,60],[45,70]] is conflict, because 45~60 is conflict
 * @param {[[Number,Number]]} numberLine
 */
export function checkNumberLineConflictEle(numberLine) {
    if (!Array.isArray(numberLine) || numberLine.length === 0) {
        throw new Error("Input must be a non-empty array of intervals.");
    }

    // Sort intervals by their start value
    numberLine.sort((a, b) => a[0] - b[0]);
    // Check for overlap between consecutive intervals
    for (let i = 1; i < numberLine.length; i++) {
        const [prevStart, prevEnd] = numberLine[i - 1];
        const [currentStart, currentEnd] = numberLine[i];

        // Overlap condition: currentStart is less than or equal to prevEnd
        if (currentStart <= prevEnd) {
            return true;
        }
    }
    return false; // No conflicts found
}

/**
 * 检查一个数是否在数轴的区间内
 * @param {Array} numberLine - 数轴的区间数组，例如 [[0, 30], [45, 50]]
 * @param {number} target - 要检查的目标数字
 * @returns {boolean} - 如果数字在区间内返回 true，否则返回 false
 */
export function checkIsInNumberLine(numberLine, target) {
    if (!Array.isArray(numberLine) || numberLine.length === 0) {
        throw new Error("Input must be a non-empty array of intervals.");
    }
    for (const [start, end] of numberLine) {
        if (typeof start !== 'number' || typeof end !== 'number' || start > end) {
            throw new Error("Each interval must be a valid [start, end] pair with start <= end.");
        }
        // 检查目标数字是否在当前区间内
        if (target >= start && target <= end) {
            return true;
        }
    }
}
