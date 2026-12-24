// The order inside mind: ways that are ready, what can be sensed now, WARDEN, the people, new questions for ways.
#include "crew.h"
namespace mind {
void menShow();
void start() { navStart(); wardenStart(); senseStart(); menStart(); ownGraph(); searchStart(); changeStart(); planStart(); answerStart(); lampsStart(); }
void step() { navBegin(); senseShare(); senseStep(); wardenStep(); planStep(); answerStep(); changeStep(); menStep(); menShow(); lampsShow(); navEnd(); }
void save(Out& o) { wardenSave(o); menSave(o); searchSave(o); changeSave(o); planSave(o); answerSave(o); } void load(In& i) { wardenLoad(i); menLoad(i); searchLoad(i); changeLoad(i); planLoad(i); answerLoad(i); }
}
