import assert from "node:assert";
import { gradeExam, stripAnswers } from "../server/grade-exam/grade-core.mjs";
const questions=[1,2,3,4,5].map(i=>({id:"q"+i,q:"Q"+i,options:["a","b"],answer:0}));
const answerKeys=Object.fromEntries(questions.map(q=>[q.id,{answer:0,explain:"شرح"}]));
// answers stripped before submission
assert.ok(stripAnswers(questions).every(q=>!("answer" in q)));
// locked until all lessons complete
assert.equal(gradeExam({questions,answerKeys,answers:{},lessonsTotal:5,lessonsCompleted:4}).error,"exam_locked");
assert.equal(gradeExam({questions,answerKeys,answers:{},lessonsTotal:0,lessonsCompleted:0}).error,"exam_locked");
// 4/5 = 80% pass, opens next level
let r=gradeExam({questions,answerKeys,answers:{q1:0,q2:0,q3:0,q4:0,q5:1},lessonsTotal:5,lessonsCompleted:5,nextLevel:"A2"});
assert.deepEqual([r.score,r.passed,r.next_level],[80,true,"A2"]);
// 3/5 = 60% fail, no next level; review only after submission
r=gradeExam({questions,answerKeys,answers:{q1:0,q2:0,q3:0,q4:1,q5:1},lessonsTotal:5,lessonsCompleted:5,nextLevel:"A2"});
assert.deepEqual([r.score,r.passed,r.next_level],[60,false,null]);
assert.equal(r.review.length,5);
console.log("grade-exam tests: 6/6 passed");
