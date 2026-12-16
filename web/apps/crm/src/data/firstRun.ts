import { addDays, format } from 'date-fns';
import type { RealGroup } from './realGroups';
import type { DemoBoardTask } from './demoAdministrators';

const prefix = 'jenga-demo-v02-';
if (!localStorage.getItem('jenga-initialized-v1') && !Object.keys(localStorage).some(key => key.startsWith(prefix))) {
  const today = new Date();
  const groups: RealGroup[] = ['A1', 'B1', 'A2', 'B2'].map((level,i) => {
    const startDate = addDays(today,i===3?7:0);
    const start = [10,12,15,17][i];
    return {
      id:'sample-'+i, code:'26-10'+i, name:'Deutsch '+level, language:'German', level,
      courseType:i%2?'mini':'intensive', hours:24, price:14400, teacherId:'t'+(i+1),
      teacherName:['Ветрова Анна','Соснов Лев','Романова Мария','Фомин Пётр'][i], textbook:'Schritte '+level,
      startDate, endDate:addDays(startDate,77),studentIds:['s'+(i*2+1),'s'+(i*2+2)],
      maxStudents:8,status:i===3?'planned':'active',
      schedule:[{dayOfWeek:startDate.getDay(), startTime:start+':00',endTime:(start+1)+':30', academicHours:2, classroom:'Аудитория '+(i+1)}]
    };
  });
  const tasks:DemoBoardTask[] = ['Уточнить время пробного занятия','Подготовить договоры для группы A1','Подтвердить аудиторию','Согласовать дату старта B2','Отправить учебные материалы'].map((title,i)=>({
    id:'sample-task-'+i,title,description:'',assigneeId:i<2?null:i===3?'u10':'u9',dueDate:format(addDays(today,i),'yyyy-MM-dd'),
    priority:i===0?'high':'medium',status:i<2?'new':i===3?'waiting':'in_progress',tags:[],subtasks:[],comments:[],createdAt:today.toISOString()
  }));
  localStorage.setItem(prefix+'created-groups',JSON.stringify(groups));
  localStorage.setItem(prefix+'admin-kanban-v1',JSON.stringify(tasks));
  localStorage.setItem(prefix+'start',today.toISOString());
}
localStorage.setItem('jenga-initialized-v1','1');
