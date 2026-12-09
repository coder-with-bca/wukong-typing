// Word lists. All lists below were written for this project.
const list = (s) => [...new Set(s.trim().split(/\s+/))];

export const LANGUAGES = {
  english: {
    label: 'english',
    group: 'natural',
    words: list(`
      about above across after again against along always among answer around away because before begin behind below
      better between bring build carry cause change check child choose close color common country course create cross
      daily decide differ doing double during early earth enough every example family father field figure finally follow
      forest friend future garden gather general giant given ground group growth happen heart heavy history human idea
      image important inside island journey keep kind knowledge large later learn letter light little living machine
      market matter measure member middle minute moment mother mountain music nature never night number object ocean
      offer often order other paper people person picture place plant point power present problem produce quick quiet
      reach ready reason record remain result river round school second sense simple sleep small social something sound
      space speak spring stand start story street strong student summer system table teacher thought through today
      together toward travel under until upon usually valley village voice water weather wheel whole window winter
      wonder world write yellow young bridge candle castle clever dragon engine finger gentle hammer hidden jungle
      kettle lantern magic narrow orange pocket rabbit silver tiger velvet wander zebra
    `),
  },
  english_advanced: {
    label: 'english advanced',
    group: 'natural',
    words: list(`
      abandon absolutely accomplish accurate acknowledge acquire adequate adjacent advantage adventure algorithm
      alternative ambitious analysis ancient anticipate apparatus appreciate approximately architecture argument
      assemble assumption atmosphere attitude authority available awareness background balance beneficial boundary
      brilliant calculate capacity category celebrate challenge character circumstance civilization collaborate
      collection combination comfortable commitment communicate community comparison competition complicated component
      concentrate conclusion confidence connection consequence considerable construction contemporary continuous
      contribute convenient conversation cooperation creativity curiosity customer database decision definitely
      democracy demonstrate dependent description determine development dimension discipline discovery distinguish
      documentation dramatically economy education effective efficiency electricity elementary emergency emphasis
      encourage engineering environment equipment essential establish evaluate evidence evolution exception excellent
      experience experiment explanation expression extraordinary fascinating flexible foundation framework frequency
      fundamental generation geography government gradually guarantee hypothesis identity illustrate imagination
      immediately implement importance impossible improvement independent individual industry influence information
      infrastructure innovation instruction integrate intelligence interaction interesting international interpret
      introduction investigate judgment knowledge landscape language leadership legendary literature magnificent
      maintenance management mathematics mechanism meditation memorable messenger metaphor military minimum motivation
      mysterious necessary negotiate neighborhood notebook objective observation occasion operation opportunity
      organization original particular passionate performance perspective philosophy photograph physical pioneer
      politics population possibility practical precisely predict preparation pressure principle priority procedure
      professional progress property protection psychology quality question reasonable recognize recommend reflection
      relationship remarkable representative requirement research resource responsibility revolution scientific
      sensitive separate significant similarity situation solution specific standard strategy structure successful
      suggestion surprising sustainable technique technology temperature territory tradition transform transparent
      understand universe valuable variation vocabulary wilderness wonderful
    `),
  },
  hinglish: {
    label: 'hinglish (roman hindi)',
    group: 'natural',
    words: list(`
      aap hum tum yeh woh kya kyun kaise kahan kab kaun bahut thoda zyada kam accha bura nahi haan theek hai hain tha
      thi hoga hogi karna kiya karte rahe chalo aao jao dekho suno bolo likho padho samajh sochna jaanna milna dena
      lena rakhna khana peena sona uthna baithna chalna bhaagna hasna rona pyaar dost yaar bhai behen maa papa ghar
      school college kitab kalam paani roti chai doodh sabzi phal mausam baarish dhoop sardi garmi raat din subah shaam
      abhi kal aaj parso jaldi dheere sahi galat seedha ulta upar neeche aage peeche andar bahar paas door saath bina
      lekin aur toh phir bhi kyunki isliye agar magar jab tak tab se mera tera uska hamara tumhara unka apna sabka
      kuch koi sab ek do teen chaar paanch das sau hazaar naya purana bada chhota lamba mota patla garam thanda meetha
      namkeen sundar mushkil aasaan zaroori madad shukriya maaf kijiye namaste sapna kahani khel gaana kaam padhai
      computer mobile internet code program pariksha result number sawaal jawaab mehnat lagan safalta
    `),
  },
  code_python: {
    label: 'code: python',
    group: 'code',
    code: true,
    words: list(`
      def class return import from as if elif else for while break continue pass try except finally raise with lambda
      yield global nonlocal assert del in is not and or None True False print() len() range() input() int() str()
      float() list() dict() set() tuple() open() type() self __init__ append() items() keys() values() sorted()
      enumerate() zip() map() filter() sum() min() max() abs() round() isinstance() super() __name__ __main__
      list.append(x) dict.get(k) "".join(a) f"{x}" x[::-1] a,b=b,a i+=1 n%2==0 def\ main(): if\ __name__
    `),
  },
  code_javascript: {
    label: 'code: javascript',
    group: 'code',
    code: true,
    words: list(`
      const let var function return if else for while switch case break continue class extends constructor new this
      async await try catch finally throw import export default from typeof instanceof null undefined true false
      console.log() arr.map() arr.filter() arr.reduce() forEach() push() pop() slice() splice() JSON.stringify()
      JSON.parse() document.getElementById() querySelector() addEventListener() Promise fetch() then() setTimeout()
      Math.floor() Math.random() Array.isArray() Object.keys() ()=>{} === !== && || ?? i++ x+=1 \`\${name}\`
      module.exports require() localStorage.getItem()
    `),
  },
  code_c_cpp: {
    label: 'code: c / c++',
    group: 'code',
    code: true,
    words: list(`
      #include <stdio.h> <iostream> int main() { } return 0; printf() scanf() for while if else switch case break
      continue struct typedef sizeof malloc() free() char float double long void const static unsigned NULL cout cin
      endl std:: vector string class public private protected template namespace using new delete int* &x *p p->next
      arr[i] i++ n-- a==b a!=b x<=y %d %s %f \\n ; // /* */
    `),
  },
  code_web: {
    label: 'code: html / css',
    group: 'code',
    code: true,
    words: list(`
      <div> </div> <span> </span> <p> </p> <h1> </h1> <a\ href=""> <img\ src=""> <ul> <li> </li> </ul> <button>
      </button> <input> <form> </form> class="" id="" display:flex; margin:0; padding:1rem; color:#fff;
      background:#000; font-size:16px; border-radius:8px; justify-content:center; align-items:center;
      grid-template-columns: position:absolute; @media width:100% height:100vh; transition:0.3s; :hover ::before
      .container #app { } var(--main) rgba(0,0,0,.5)
    `),
  },
};
