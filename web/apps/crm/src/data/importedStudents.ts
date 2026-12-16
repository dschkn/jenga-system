import type { Student } from '../types';
const start = localStorage.getItem('jenga-demo-v02-start');
export const importedStudents: Student[] = !start ? [] : ['Орлова Мира','Мостов Ян','Рощина Лиза','Полева Ника','Ильин Максим','Уткина Анна','Смирнова Кира','Панов Лев'].map((name,i)=>({
  name,id:'s'+(i+1),phone:'',email:'pupil'+i+'@example.test',language:'German',currentLevel:(['A1','B1','A2','B2'] as const)[Math.floor(i/2)],
  status:'active',paymentStatus:i%2?'pending':'paid',joinDate:new Date(start),balance:0,notes:''
}));
