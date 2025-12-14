import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Vibration,
} from 'react-native';
import { database } from './firebaseConfig';
import { ref, onValue, off, limitToLast, query } from 'firebase/database';
import { LineChart } from 'react-native-chart-kit';

const AXES = ['x', 'y', 'z'];
const TILT_LIMIT = 30;
const SEVERITY_STATES = [
  {
    id: 'stable',
    label: 'Stable',
    color: '#1b9aaa',
    fill: '#d7f5ff',
    max: 8,
  },
  {
    id: 'noticeable',
    label: 'Noticeable lean',
    color: '#f7b32b',
    fill: '#fff3d0',
    max: 18,
  },
  {
    id: 'critical',
    label: 'Critical tilt',
    color: '#ff5964',
    fill: '#ffe0e4',
    max: Number.POSITIVE_INFINITY,
  },
];
const ROOMS = [
  { id: 'room-1', label: 'Lobby', tone: '#d9e9ff' },
  { id: 'room-2', label: 'Security', tone: '#dfe6ff' },
  { id: 'room-3', label: 'Office A', tone: '#d9f6ff' },
  { id: 'room-4', label: 'Office B', tone: '#e8e1ff' },
  { id: 'room-5', label: 'Server', tone: '#ffe7d9' },
  { id: 'room-6', label: 'Maintenance', tone: '#f6ffd9' },
];

const FLOORS_RENDER = [
  [ROOMS[4], ROOMS[5]],
  [ROOMS[2], ROOMS[3]],
  [ROOMS[0], ROOMS[1]],
];

const createInitialState = () => {
  const state = {};
  ROOMS.forEach((room) => {
    state[room.id] = { x: 0, y: 0, z: 0 };
  });
  return state;
};

const getTiltState = (tilt) => {
  const severity = Math.max(Math.abs(tilt.x), Math.abs(tilt.y));
  const state =
    SEVERITY_STATES.find((entry) => severity < entry.max) ||
    SEVERITY_STATES[SEVERITY_STATES.length - 1];
  return { ...state, severity };
};

// Window colors based on severity
const getWindowColor = (state) => {
  switch (state.id) {
    case 'critical':
      return '#ef4444'; // Red
    case 'noticeable':
      return '#f59e0b'; // Orange/Yellow
    default:
      return '#60A5FA'; // Blue (stable)
  }
};

const screenWidth = Dimensions.get('window').width;

export default function App() {
  const initialStateRef = useRef(createInitialState());
  const [roomTilts, setRoomTilts] = useState(initialStateRef.current);
  const [selectedRoomId, setSelectedRoomId] = useState(ROOMS[0].id);
  
  // Firebase connection state
  const [isConnected, setIsConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [firebaseError, setFirebaseError] = useState(null);
  
  // History data for charts
  const [historyData, setHistoryData] = useState({});
  
  // Alerts
  const [alerts, setAlerts] = useState([]);
  const [showAlerts, setShowAlerts] = useState(false);
  
  // Thresholds
  const [thresholds, setThresholds] = useState({ warning: 8, critical: 18 });

  // Connect to Firebase
  useEffect(() => {
    if (!database) {
      setFirebaseError('Firebase not initialized');
      return;
    }

    const sensorRef = ref(database, 'sensors');
    const historyRef = ref(database, 'history');
    const alertsRef = query(ref(database, 'alerts'), limitToLast(10));
    const thresholdsRef = ref(database, 'settings/thresholds');

    // Listen to sensor data
    const unsubSensors = onValue(sensorRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setRoomTilts(prev => ({ ...prev, ...data }));
        setIsConnected(true);
        setLastUpdate(new Date().toLocaleTimeString());
        setFirebaseError(null);
      }
    }, (error) => {
      setIsConnected(false);
      setFirebaseError(error.message);
    });

    // Listen to history data
    const unsubHistory = onValue(historyRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setHistoryData(data);
      }
    });

    // Listen to alerts
    const unsubAlerts = onValue(alertsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const alertList = Object.entries(data).map(([key, value]) => ({
          id: key,
          ...value
        })).reverse();
        
        // Check for new critical alerts
        if (alertList.length > 0 && alertList[0].level === 'critical') {
          const lastAlert = alerts[0];
          if (!lastAlert || lastAlert.id !== alertList[0].id) {
            Vibration.vibrate([0, 200, 100, 200]);
          }
        }
        
        setAlerts(alertList);
      }
    });

    // Listen to thresholds
    const unsubThresholds = onValue(thresholdsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setThresholds(data);
      }
    });

    return () => {
      off(sensorRef);
      off(historyRef);
      off(alertsRef);
      off(thresholdsRef);
    };
  }, []);

  const windowAnimatedTilts = useRef(
    ROOMS.reduce((acc, room) => {
      acc[room.id] = AXES.reduce((axisAcc, axis) => {
        axisAcc[axis] = new Animated.Value(
          initialStateRef.current[room.id][axis]
        );
        return axisAcc;
      }, {});
      return acc;
    }, {})
  ).current;

  const buildingAnimatedTilt = useRef(
    AXES.reduce(
      (acc, axis) => ({
        ...acc,
        [axis]: new Animated.Value(initialStateRef.current[ROOMS[0].id][axis]),
      }),
      {}
    )
  ).current;

  const currentTilt = roomTilts[selectedRoomId];
  const currentHistory = historyData[selectedRoomId] || [];

  // Animate tilts
  useEffect(() => {
    ROOMS.forEach((room) => {
      AXES.forEach((axis) => {
        Animated.spring(windowAnimatedTilts[room.id][axis], {
          toValue: roomTilts[room.id][axis],
          damping: 12,
          stiffness: 120,
          mass: 0.8,
          useNativeDriver: true,
        }).start();
      });
    });

    const averages = AXES.reduce(
      (acc, axis) => {
        const total = ROOMS.reduce(
          (sum, room) => sum + roomTilts[room.id][axis],
          0
        );
        return { ...acc, [axis]: total / ROOMS.length };
      },
      { x: 0, y: 0, z: 0 }
    );

    AXES.forEach((axis) => {
      Animated.spring(buildingAnimatedTilt[axis], {
        toValue: averages[axis],
        damping: 12,
        stiffness: 120,
        mass: 0.8,
        useNativeDriver: true,
      }).start();
    });
  }, [roomTilts]);

  const buildingTiltStyle = useMemo(
    () => ({
      transform: [
        { perspective: 900 },
        {
          rotateX: buildingAnimatedTilt.x.interpolate({
            inputRange: [-TILT_LIMIT, TILT_LIMIT],
            outputRange: [`-${TILT_LIMIT}deg`, `${TILT_LIMIT}deg`],
          }),
        },
        {
          rotateY: buildingAnimatedTilt.y.interpolate({
            inputRange: [-TILT_LIMIT, TILT_LIMIT],
            outputRange: [`-${TILT_LIMIT}deg`, `${TILT_LIMIT}deg`],
          }),
        },
        {
          rotateZ: buildingAnimatedTilt.z.interpolate({
            inputRange: [-TILT_LIMIT, TILT_LIMIT],
            outputRange: [`-${TILT_LIMIT}deg`, `${TILT_LIMIT}deg`],
          }),
        },
      ],
    }),
    [buildingAnimatedTilt.x, buildingAnimatedTilt.y, buildingAnimatedTilt.z]
  );

  const { label: status, color: statusColor } = getTiltState(currentTilt);

  // Prepare chart data
  const chartData = useMemo(() => {
    if (currentHistory.length < 2) {
      return null;
    }
    
    const labels = currentHistory.slice(-10).map((p, i) => 
      i % 3 === 0 ? p.t?.split(':').slice(1).join(':') || '' : ''
    );
    
    return {
      labels,
      datasets: [
        {
          data: currentHistory.slice(-10).map(p => p.x || 0),
          color: (opacity = 1) => `rgba(59, 130, 246, ${opacity})`,
          strokeWidth: 2,
        },
        {
          data: currentHistory.slice(-10).map(p => p.y || 0),
          color: (opacity = 1) => `rgba(239, 68, 68, ${opacity})`,
          strokeWidth: 2,
        },
      ],
      legend: ['X Axis', 'Y Axis'],
    };
  }, [currentHistory]);

  // Count active alerts
  const criticalCount = alerts.filter(a => a.level === 'critical').length;
  const warningCount = alerts.filter(a => a.level === 'warning').length;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.title}>Building Tilt Monitor</Text>
          <View style={styles.headerRight}>
            {alerts.length > 0 && (
              <Pressable 
                style={styles.alertBadge}
                onPress={() => setShowAlerts(!showAlerts)}
              >
                <Text style={styles.alertBadgeText}>
                  {criticalCount > 0 ? `🚨 ${criticalCount}` : `⚠️ ${warningCount}`}
                </Text>
              </Pressable>
            )}
            <View
              style={[
                styles.connectButton,
                isConnected && styles.connectButtonActive
              ]}
            >
              <View style={[
                styles.connectDot,
                { backgroundColor: isConnected ? '#22c55e' : '#94a3b8' }
              ]} />
              <Text style={styles.connectButtonText}>
                {isConnected ? 'Live' : 'Waiting...'}
              </Text>
            </View>
          </View>
        </View>
        <Text style={styles.subtitle}>
          {firebaseError 
            ? `Error: ${firebaseError}`
            : isConnected 
              ? `Firebase connected | Updated ${lastUpdate}` 
              : 'Waiting for sensor data from Firebase...'}
        </Text>
      </View>

      {/* Alert Banner */}
      {showAlerts && alerts.length > 0 && (
        <View style={styles.alertPanel}>
          <View style={styles.alertPanelHeader}>
            <Text style={styles.alertPanelTitle}>Recent Alerts</Text>
            <Pressable onPress={() => setShowAlerts(false)}>
              <Text style={styles.alertPanelClose}>Close</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.alertList} horizontal={false}>
            {alerts.slice(0, 5).map((alert) => (
              <View 
                key={alert.id} 
                style={[
                  styles.alertItem,
                  alert.level === 'critical' ? styles.alertCritical : styles.alertWarning
                ]}
              >
                <Text style={styles.alertLevel}>
                  {alert.level === 'critical' ? '🚨' : '⚠️'} {alert.level.toUpperCase()}
                </Text>
                <Text style={styles.alertRoom}>
                  {ROOMS.find(r => r.id === alert.room)?.label || alert.room}
                </Text>
                <Text style={styles.alertValue}>{alert.severity}°</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.sceneContainer}>
          <View style={styles.scene}>
            <View style={styles.sun} />
            <View style={styles.cloudOne} />
            <View style={styles.cloudTwo} />
            <Animated.View style={[styles.buildingWrapper, buildingTiltStyle]}>
              <View style={styles.roof} />
              <View style={styles.buildingBody}>
                {FLOORS_RENDER.map((floor, idx) => (
                  <View key={`floor-${idx}`} style={styles.floorRow}>
                    {floor.map((room) => {
                      const isSelected = room.id === selectedRoomId;
                      const roomState = getTiltState(roomTilts[room.id]);
                      const windowColor = getWindowColor(roomState);
                      const windowTiltStyle = {
                        transform: [
                          {
                            rotateZ: windowAnimatedTilts[room.id].z.interpolate({
                              inputRange: [-TILT_LIMIT, TILT_LIMIT],
                              outputRange: [`-${TILT_LIMIT}deg`, `${TILT_LIMIT}deg`],
                            }),
                          },
                        ],
                      };
                      return (
                        <Pressable
                          key={room.id}
                          onPress={() => setSelectedRoomId(room.id)}
                          style={[
                            styles.windowContainer,
                            isSelected && styles.windowSelected,
                            roomState.id === 'critical' && styles.windowCritical,
                            roomState.id === 'noticeable' && styles.windowWarning,
                          ]}
                        >
                          <Animated.View
                            style={[
                              styles.windowGlass, 
                              windowTiltStyle,
                              { backgroundColor: windowColor }
                            ]}
                          >
                            <View style={styles.windowGlare} />
                            <Text style={styles.roomTextLabel}>
                              {room.label}
                            </Text>
                            <Text style={styles.windowSeverity}>
                              {roomState.severity.toFixed(1)}°
                            </Text>
                          </Animated.View>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
                <View style={styles.doorWrapper}>
                  <View style={styles.doorFrame}>
                    <View style={styles.doorPanel}>
                      <View style={styles.doorKnob} />
                    </View>
                  </View>
                </View>
              </View>
              <View style={styles.base} />
            </Animated.View>
            <View style={styles.ground} />
          </View>
          <View style={[styles.statusBadge, { borderColor: statusColor }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>{status}</Text>
          </View>
        </View>

        <View style={styles.controlsContainer}>
          {/* Sensor Readout Card */}
          <View style={styles.readoutCard}>
            <Text style={styles.readoutTitle}>
              Sensor: {ROOMS.find((r) => r.id === selectedRoomId)?.label}
            </Text>
            {AXES.map((axis) => (
              <View key={axis} style={styles.readoutRow}>
                <Text style={styles.readoutLabel}>
                  {axis.toUpperCase()} axis
                </Text>
                <Text style={[
                  styles.readoutValue,
                  Math.abs(currentTilt[axis]) >= thresholds.critical && styles.readoutCritical,
                  Math.abs(currentTilt[axis]) >= thresholds.warning && Math.abs(currentTilt[axis]) < thresholds.critical && styles.readoutWarning,
                ]}>
                  {currentTilt[axis].toFixed(1)}°
                </Text>
              </View>
            ))}
            
            {/* Threshold Indicators */}
            <View style={styles.thresholdIndicator}>
              <View style={styles.thresholdItem}>
                <View style={[styles.thresholdDot, { backgroundColor: '#f7b32b' }]} />
                <Text style={styles.thresholdText}>Warning: {thresholds.warning}°</Text>
              </View>
              <View style={styles.thresholdItem}>
                <View style={[styles.thresholdDot, { backgroundColor: '#ff5964' }]} />
                <Text style={styles.thresholdText}>Critical: {thresholds.critical}°</Text>
              </View>
            </View>
          </View>

          {/* History Chart */}
          {chartData && (
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>Tilt History</Text>
              <LineChart
                data={chartData}
                width={screenWidth - 60}
                height={180}
                yAxisSuffix="°"
                yAxisInterval={1}
                chartConfig={{
                  backgroundColor: '#ffffff',
                  backgroundGradientFrom: '#ffffff',
                  backgroundGradientTo: '#ffffff',
                  decimalPlaces: 1,
                  color: (opacity = 1) => `rgba(14, 23, 44, ${opacity})`,
                  labelColor: (opacity = 1) => `rgba(100, 116, 139, ${opacity})`,
                  style: { borderRadius: 16 },
                  propsForDots: {
                    r: '3',
                    strokeWidth: '1',
                  },
                  propsForBackgroundLines: {
                    strokeDasharray: '',
                    stroke: '#e2e8f0',
                    strokeWidth: 1,
                  },
                }}
                bezier
                style={styles.chart}
                withInnerLines={true}
                withOuterLines={false}
                withVerticalLines={false}
                withHorizontalLines={true}
                fromZero={false}
              />
              <View style={styles.chartLegend}>
                <View style={styles.chartLegendItem}>
                  <View style={[styles.chartLegendDot, { backgroundColor: '#3b82f6' }]} />
                  <Text style={styles.chartLegendText}>X Axis</Text>
                </View>
                <View style={styles.chartLegendItem}>
                  <View style={[styles.chartLegendDot, { backgroundColor: '#ef4444' }]} />
                  <Text style={styles.chartLegendText}>Y Axis</Text>
                </View>
              </View>
            </View>
          )}

          {/* Status Legend */}
          <View style={styles.legendCard}>
            <Text style={styles.legendTitle}>Building Status Legend</Text>
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: '#60A5FA' }]} />
                <View>
                  <Text style={styles.legendLabel}>Stable</Text>
                  <Text style={styles.legendRange}>&lt; {thresholds.warning}°</Text>
                </View>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: '#f59e0b' }]} />
                <View>
                  <Text style={styles.legendLabel}>Warning</Text>
                  <Text style={styles.legendRange}>{thresholds.warning}° - {thresholds.critical}°</Text>
                </View>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: '#ef4444' }]} />
                <View>
                  <Text style={styles.legendLabel}>Critical</Text>
                  <Text style={styles.legendRange}>≥ {thresholds.critical}°</Text>
                </View>
              </View>
            </View>
            <Text style={styles.legendHint}>Tap a room on the building to view details</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f6fb',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0e172c',
  },
  subtitle: {
    fontSize: 13,
    color: '#5c6370',
    marginTop: 4,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  alertBadge: {
    backgroundColor: '#fef2f2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  alertBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  connectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  connectButtonActive: {
    backgroundColor: '#f0fdf4',
    borderColor: '#22c55e',
  },
  connectDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  connectButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0e172c',
  },
  alertPanel: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginBottom: 10,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  alertPanelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  alertPanelTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0e172c',
  },
  alertPanelClose: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '600',
  },
  alertList: {
    maxHeight: 150,
  },
  alertItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 6,
    gap: 12,
  },
  alertCritical: {
    backgroundColor: '#fef2f2',
  },
  alertWarning: {
    backgroundColor: '#fffbeb',
  },
  alertLevel: {
    fontSize: 12,
    fontWeight: '700',
    width: 80,
  },
  alertRoom: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0e172c',
    flex: 1,
  },
  alertValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0e172c',
  },
  sceneContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  scene: {
    width: '100%',
    height: 340,
    position: 'relative',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sun: {
    position: 'absolute',
    top: 20,
    right: 40,
    width: 60,
    height: 60,
    borderRadius: 999,
    backgroundColor: '#ffd166',
    opacity: 0.4,
  },
  cloudOne: {
    position: 'absolute',
    top: 60,
    left: 30,
    width: 90,
    height: 36,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    opacity: 0.5,
  },
  cloudTwo: {
    position: 'absolute',
    top: 100,
    right: 70,
    width: 110,
    height: 40,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    opacity: 0.4,
  },
  buildingWrapper: {
    width: 180,
    alignItems: 'center',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 10 },
    zIndex: 10,
  },
  roof: {
    width: 200,
    height: 18,
    backgroundColor: '#C2410C',
    borderRadius: 4,
    borderWidth: 3,
    borderColor: '#1A202C',
    marginBottom: -3,
    zIndex: 20,
  },
  buildingBody: {
    width: 170,
    backgroundColor: '#FCD34D',
    borderWidth: 3,
    borderColor: '#1A202C',
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    zIndex: 10,
  },
  floorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 14,
    gap: 10,
  },
  windowContainer: {
    width: 55,
    height: 55,
    backgroundColor: '#1A202C',
    padding: 3,
    borderRadius: 3,
  },
  windowSelected: {
    borderWidth: 2,
    borderColor: '#fff',
  },
  windowCritical: {
    borderWidth: 2,
    borderColor: '#ff5964',
    shadowColor: '#ef4444',
    shadowOpacity: 0.8,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  windowWarning: {
    borderWidth: 2,
    borderColor: '#f59e0b',
    shadowColor: '#f59e0b',
    shadowOpacity: 0.5,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  windowGlass: {
    flex: 1,
    backgroundColor: '#60A5FA',
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomTextLabel: {
    fontSize: 7,
    fontWeight: 'bold',
    color: 'rgba(255,255,255,0.9)',
    textAlign: 'center',
    zIndex: 2,
  },
  windowSeverity: {
    fontSize: 10,
    fontWeight: '800',
    color: '#fff',
    textAlign: 'center',
    zIndex: 2,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  windowGlare: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 30,
    height: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
    transform: [{ rotate: '45deg' }],
  },
  doorWrapper: {
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  doorFrame: {
    width: 40,
    height: 55,
    backgroundColor: '#1A202C',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 3,
    paddingBottom: 0,
  },
  doorPanel: {
    flex: 1,
    backgroundColor: '#78350F',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    position: 'relative',
  },
  doorKnob: {
    position: 'absolute',
    top: '50%',
    right: 6,
    width: 4,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#FCD34D',
  },
  base: {
    width: 200,
    height: 12,
    backgroundColor: '#4A2511',
    borderRadius: 4,
    borderWidth: 3,
    borderColor: '#1A202C',
    marginTop: -3,
    zIndex: 20,
  },
  ground: {
    position: 'absolute',
    bottom: 0,
    width: '120%',
    height: 40,
    backgroundColor: '#cbd5e1',
    borderTopLeftRadius: 100,
    borderTopRightRadius: 100,
    opacity: 0.5,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
    marginRight: 8,
  },
  statusText: {
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    fontSize: 13,
  },
  controlsContainer: {
    gap: 16,
  },
  readoutCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  readoutTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0e172c',
    marginBottom: 16,
  },
  readoutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  readoutLabel: {
    color: '#64748b',
    fontSize: 15,
    fontWeight: '500',
  },
  readoutValue: {
    fontWeight: '700',
    fontSize: 17,
    color: '#0e172c',
    fontVariant: ['tabular-nums'],
  },
  readoutWarning: {
    color: '#f7b32b',
  },
  readoutCritical: {
    color: '#ff5964',
  },
  thresholdIndicator: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  thresholdItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  thresholdDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  thresholdText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },
  chartCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  chartTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0e172c',
    marginBottom: 16,
  },
  chart: {
    marginLeft: -10,
    borderRadius: 16,
  },
  chartLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
    marginTop: 12,
  },
  chartLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chartLegendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  chartLegendText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },
  legendCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  legendTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0e172c',
    marginBottom: 16,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  legendColor: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#1A202C',
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0e172c',
  },
  legendRange: {
    fontSize: 10,
    color: '#64748b',
  },
  legendHint: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 16,
    fontStyle: 'italic',
  },
});
