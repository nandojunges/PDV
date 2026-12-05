import test from "node:test";
import assert from "node:assert/strict";
import {abbreviateMealName} from "../src/print/mealName.js";
test("Abrevia nomes sem perder primeiro e último sobrenome",()=>{assert.equal(abbreviateMealName("Ivo Rinaldo Arnold"),"Ivo R. Arnold");assert.equal(abbreviateMealName("Maria Clara da Silva"),"Maria C. Silva");assert.equal(abbreviateMealName("Ana Silva"),"Ana Silva");});
