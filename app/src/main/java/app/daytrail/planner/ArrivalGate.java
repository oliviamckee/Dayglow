package app.daytrail.planner;

final class ArrivalGate {
    static boolean allow(boolean paired,long left,long now) {
        return !paired || (left>0 && now>=left && now-left<24*60*60*1000L);
    }
}
