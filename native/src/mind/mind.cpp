// The order inside mind: ways that are ready, what can be sensed now, WARDEN, the people, new questions for ways.
#include "crew.h"
namespace mind {
void menShow(); void judgeStep() /* judge.cpp: only with --judge=1 */;
void start() { navStart(); wardenStart(); senseStart(); menStart(); ownGraph(); searchStart(); changeStart(); planStart(); huntStart(); answerStart(); lampsStart(); }
void step() { navBegin(); senseShare(); senseStep(); wardenStep(); planStep(); answerStep(); changeStep(); menStep(); menShow(); lampsShow(); judgeStep(); navEnd(); }
void save(Out& o) { wardenSave(o); menSave(o); searchSave(o); changeSave(o); planSave(o); huntSave(o); answerSave(o); navSave(o); } void load(In& i) { wardenLoad(i); menLoad(i); searchLoad(i); changeLoad(i); planLoad(i); huntLoad(i); answerLoad(i); navLoad(i); }
}
