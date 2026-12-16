import type { NormalizedTeacherScheduleItem } from '../types/normalized';

export type DemoScheduleSeed = Omit<
  NormalizedTeacherScheduleItem,
  'start' | 'end' | 'commentIds' | 'createdAt' | 'updatedAt'
> & {
  date: string;
  startTime: string;
  endTime: string;
};

import {realGroups} from './realGroups';
import {addDays,format} from 'date-fns';
export const demoScheduleAugust2026: DemoScheduleSeed[] = realGroups.filter(g=>g.id.startsWith('sample-')).flatMap(group=>
  Array.from({length:12},(_,i)=>({
    id:'group_'+group.id+'_'+format(addDays(group.startDate,i*7),'yyyyMMdd')+'_'+i,
    groupId:group.id,groupName:group.name,groupLevel:group.level,groupLanguage:group.language,courseType:group.courseType,
    teacherId:group.teacherId!,teacherName:group.teacherName,lessonType:'lesson' as const,format:'offline' as const,status:'planned',
    date:format(addDays(group.startDate,i*7),'yyyy-MM-dd'),startTime:group.schedule[0].startTime,endTime:group.schedule[0].endTime,
    classroomName:group.schedule[0].classroom,capacity:group.maxStudents,currentStudents:group.studentIds.length
  }))
);
