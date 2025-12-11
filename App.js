import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const AXES = ['x', 'y', 'z'];
const TILT_LIMIT = 30;
const STEP = 2.5;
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

// Render order: Top to Bottom
// 3rd Floor: Server (5), Maint (6)
// 2nd Floor: Office A (3), Office B (4)
// 1st Floor: Lobby (1), Security (2)
// Note: Array indices are 0-based, so room-1 is at index 0.
const FLOORS_RENDER = [
  [ROOMS[4], ROOMS[5]], // Top
  [ROOMS[2], ROOMS[3]], // Middle
  [ROOMS[0], ROOMS[1]], // Bottom
];


const createInitialState = () => {
  const state = {};
  ROOMS.forEach((room) => {
    state[room.id] = { x: -4.5, y: 3.2, z: 0 };
  });
  return state;
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const randomBetween = (min, max) =>
  Number((Math.random() * (max - min) + min).toFixed(1));

const getTiltState = (tilt) => {
  const severity = Math.max(Math.abs(tilt.x), Math.abs(tilt.y));
  const state =
    SEVERITY_STATES.find((entry) => severity < entry.max) ||
    SEVERITY_STATES[SEVERITY_STATES.length - 1];
  return { ...state, severity };
};

const AxisControl = ({ axis, value, onChange }) => (
  <View style={styles.axisRow}>
    <Text style={styles.axisLabel}>{axis.toUpperCase()}</Text>
    <View style={styles.axisButtons}>
      <Pressable
        style={[styles.axisButton, styles.axisButtonGhost]}
        onPress={() => onChange(value - STEP)}
      >
        <Text style={styles.axisButtonText}>-</Text>
      </Pressable>
      <Pressable
        style={[styles.axisButton, styles.axisButtonGhost]}
        onPress={() => onChange(value + STEP)}
      >
        <Text style={styles.axisButtonText}>+</Text>
      </Pressable>
    </View>
    <Text style={styles.axisValue}>{value.toFixed(1)}°</Text>
  </View>
);

export default function App() {
  const initialStateRef = useRef(createInitialState());
  // State now holds tilt for each room
  const [roomTilts, setRoomTilts] = useState(initialStateRef.current);
  // Currently selected room ID to view/control
  const [selectedRoomId, setSelectedRoomId] = useState(ROOMS[0].id);
  
  // WebSocket connection state
  const [serverIP, setServerIP] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const wsRef = useRef(null);
  const WS_PORT = 8080;

  // Connect to Raspberry Pi WebSocket server
  const connectToServer = (ip) => {
    if (!ip || ip.trim() === '') {
      setConnectionError('Please enter an IP address');
      return;
    }

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    setIsConnecting(true);
    setConnectionError('');
    const wsUrl = `ws://${ip.trim()}:${WS_PORT}`;
    
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      // Set connection timeout
      const timeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          setConnectionError('Connection timeout - check IP and server');
          setIsConnecting(false);
        }
      }, 5000);

      ws.onopen = () => {
        clearTimeout(timeout);
        console.log('Connected to Raspberry Pi');
        setIsConnected(true);
        setIsConnecting(false);
        setShowConnectModal(false);
        setServerIP(ip.trim());
      };

      ws.onmessage = (event) => {
        try {
          const sensorData = JSON.parse(event.data);
          setRoomTilts(prev => ({ ...prev, ...sensorData }));
        } catch (e) {
          console.log('Parse error:', event.data);
        }
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        setConnectionError('Connection failed - is the server running?');
      };

      ws.onclose = () => {
        clearTimeout(timeout);
        console.log('Disconnected from Raspberry Pi');
        setIsConnected(false);
        setIsConnecting(false);
        wsRef.current = null;
      };
    } catch (error) {
      console.error('Connection error:', error);
      setConnectionError('Invalid IP address format');
      setIsConnecting(false);
    }
  };

  // Disconnect from server
  const disconnectFromServer = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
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

  // Animated values for the global building visualization (averaged)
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

  const updateAxis = (axis, value) => {
    setRoomTilts((prev) => ({
      ...prev,
      [selectedRoomId]: {
        ...prev[selectedRoomId],
        [axis]: clamp(value, -TILT_LIMIT, TILT_LIMIT),
      },
    }));
  };

  // Animate selected room windows + building average whenever data changes
  useEffect(() => {
    // Animate per room windows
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

    // Compute average tilt for building shell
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
  }, [roomTilts, windowAnimatedTilts, buildingAnimatedTilt]);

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

  const randomizeTilt = () => {
    const newTilts = {};
    ROOMS.forEach((room) => {
      newTilts[room.id] = {
        x: randomBetween(-20, 20),
        y: randomBetween(-20, 20),
        z: randomBetween(-15, 15),
      };
    });
    setRoomTilts(newTilts);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      
      {/* Connection Modal */}
      <Modal
        visible={showConnectModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowConnectModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Connect to Raspberry Pi</Text>
            <Text style={styles.modalSubtitle}>
              Enter the IP address of your Raspberry Pi running the server
            </Text>
            
            <TextInput
              style={styles.ipInput}
              placeholder="e.g. 192.168.1.50 or localhost"
              placeholderTextColor="#94a3b8"
              value={serverIP}
              onChangeText={setServerIP}
              keyboardType="default"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus={true}
            />
            
            {connectionError ? (
              <Text style={styles.errorText}>{connectionError}</Text>
            ) : null}
            
            <View style={styles.modalButtons}>
              <Pressable
                style={styles.modalButtonCancel}
                onPress={() => {
                  setShowConnectModal(false);
                  setConnectionError('');
                }}
              >
                <Text style={styles.modalButtonCancelText}>Cancel</Text>
              </Pressable>
              
              <Pressable
                style={[styles.modalButtonConnect, isConnecting && styles.modalButtonDisabled]}
                onPress={() => connectToServer(serverIP)}
                disabled={isConnecting}
              >
                <Text style={styles.modalButtonConnectText}>
                  {isConnecting ? 'Connecting...' : 'Connect'}
                </Text>
              </Pressable>
            </View>
            
            <Text style={styles.modalHint}>
              💡 Run "hostname -I" on your Pi to find the IP
            </Text>
            
            <Pressable
              style={styles.quickConnectButton}
              onPress={() => {
                setServerIP('192.168.1.6');
                connectToServer('192.168.1.6');
              }}
            >
              <Text style={styles.quickConnectText}>⚡ Quick Connect: 192.168.1.6</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.title}>Building Tilt Monitor</Text>
          <Pressable
            style={[
              styles.connectButton,
              isConnected && styles.connectButtonActive
            ]}
            onPress={() => {
              if (isConnected) {
                disconnectFromServer();
              } else {
                setShowConnectModal(true);
              }
            }}
          >
            <View style={[
              styles.connectDot,
              { backgroundColor: isConnected ? '#22c55e' : '#94a3b8' }
            ]} />
            <Text style={styles.connectButtonText}>
              {isConnected ? 'Live' : 'Connect'}
            </Text>
          </Pressable>
        </View>
        <Text style={styles.subtitle}>
          {isConnected 
            ? `📡 Connected to ${serverIP}` 
            : 'Demo mode — tap Connect to link Raspberry Pi'}
        </Text>
      </View>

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
                      const windowTiltStyle = {
                        transform: [
                          {
                            rotateZ: windowAnimatedTilts[room.id].z.interpolate({
                              inputRange: [-TILT_LIMIT, TILT_LIMIT],
                              outputRange: [
                                `-${TILT_LIMIT}deg`,
                                `${TILT_LIMIT}deg`,
                              ],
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
                          ]}
                        >
                          <Animated.View
                            style={[styles.windowGlass, windowTiltStyle]}
                          >
                            <View style={styles.windowGlare} />
                            <Text style={styles.roomTextLabel}>
                              {room.label}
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
          <View style={styles.readoutCard}>
            <Text style={styles.readoutTitle}>
              Sensor: {ROOMS.find((r) => r.id === selectedRoomId)?.label}
            </Text>
            {AXES.map((axis) => (
              <View key={axis} style={styles.readoutRow}>
                <Text style={styles.readoutLabel}>
                  {axis.toUpperCase()} axis
                </Text>
                <Text style={styles.readoutValue}>
                  {currentTilt[axis].toFixed(1)}°
                </Text>
              </View>
            ))}
            <Pressable style={styles.randomButton} onPress={randomizeTilt}>
              <Text style={styles.randomButtonText}>Randomize All Sensors</Text>
            </Pressable>
          </View>

          <View style={styles.heatmapCard}>
            <Text style={styles.heatmapTitle}>Room Heatmap</Text>
            <View style={styles.heatmapGrid}>
              {FLOORS_RENDER.map((floor, idx) => (
                <View key={`heatmap-floor-${idx}`} style={styles.heatmapRow}>
                  {floor.map((room) => {
                    const tilt = roomTilts[room.id];
                    const { label, color, fill, severity } = getTiltState(tilt);
                    const isSelected = room.id === selectedRoomId;
                    return (
                      <Pressable
                        key={`heatmap-${room.id}`}
                        onPress={() => setSelectedRoomId(room.id)}
                        style={[
                          styles.heatmapCell,
                          { backgroundColor: fill, borderColor: color },
                          isSelected && styles.heatmapCellSelected,
                        ]}
                      >
                        <Text style={styles.heatmapRoomText}>{room.label}</Text>
                        <Text style={styles.heatmapValue}>
                          {severity.toFixed(1)}°
                        </Text>
                        <Text style={[styles.heatmapBadge, { color }]}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
            <View style={styles.heatmapLegend}>
              {SEVERITY_STATES.map((state) => (
                <View key={state.id} style={styles.heatmapLegendItem}>
                  <View
                    style={[
                      styles.heatmapLegendSwatch,
                      { backgroundColor: state.fill, borderColor: state.color },
                    ]}
                  />
                  <View>
                    <Text style={styles.heatmapLegendLabel}>{state.label}</Text>
                    <Text style={styles.heatmapLegendRange}>
                      {state.id === 'critical'
                        ? '≥ 18°'
                        : `< ${state.max.toFixed(0)}°`}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.controlsCard}>
            <Text style={styles.controlsTitle}>Manual Override</Text>
            {AXES.map((axis) => (
              <AxisControl
                key={axis}
                axis={axis}
                value={currentTilt[axis]}
                onChange={(value) => updateAxis(axis, value)}
              />
            ))}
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
    fontSize: 28,
    fontWeight: '700',
    color: '#0e172c',
  },
  subtitle: {
    fontSize: 14,
    color: '#5c6370',
    marginTop: 4,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  connectButtonConnecting: {
    backgroundColor: '#fffbeb',
    borderColor: '#f59e0b',
  },
  connectDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0e172c',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 20,
  },
  ipInput: {
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 18,
    color: '#0e172c',
    textAlign: 'center',
    borderWidth: 2,
    borderColor: '#e2e8f0',
    marginBottom: 12,
  },
  errorText: {
    color: '#ef4444',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 12,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  modalButtonCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  modalButtonCancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#64748b',
  },
  modalButtonConnect: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    alignItems: 'center',
  },
  modalButtonDisabled: {
    backgroundColor: '#94a3b8',
  },
  modalButtonConnectText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  modalHint: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 16,
  },
  quickConnectButton: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#dbeafe',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  quickConnectText: {
    color: '#1d4ed8',
    fontWeight: '600',
    fontSize: 14,
    textAlign: 'center',
  },
  connectButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0e172c',
  },
  sceneContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  scene: {
    width: '100%',
    height: 360,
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
    backgroundColor: '#C2410C', // Dark orange/red
    borderRadius: 4,
    borderWidth: 3,
    borderColor: '#1A202C',
    marginBottom: -3, // Overlap slightly
    zIndex: 20,
  },
  buildingBody: {
    width: 170,
    backgroundColor: '#FCD34D', // Yellow facade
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
    backgroundColor: '#1A202C', // Border color for window
    padding: 3,
    borderRadius: 3,
  },
  windowSelected: {
    borderWidth: 2,
    borderColor: '#fff',
  },
  windowGlass: {
    flex: 1,
    backgroundColor: '#60A5FA', // Blue window
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomTextLabel: {
    fontSize: 8,
    fontWeight: 'bold',
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    zIndex: 2,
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
    backgroundColor: '#78350F', // Brown door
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
    backgroundColor: '#4A2511', // Dark brown base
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
  randomButton: {
    marginTop: 8,
    backgroundColor: '#0f172a',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  randomButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  heatmapCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  heatmapTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0e172c',
    marginBottom: 16,
  },
  heatmapGrid: {
    gap: 12,
    marginBottom: 16,
  },
  heatmapRow: {
    flexDirection: 'row',
    gap: 12,
  },
  heatmapCell: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 2,
  },
  heatmapCellSelected: {
    shadowColor: '#0e172c',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  heatmapRoomText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0e172c',
    marginBottom: 4,
  },
  heatmapValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0e172c',
    fontVariant: ['tabular-nums'],
    marginBottom: 6,
  },
  heatmapBadge: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heatmapLegend: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  heatmapLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heatmapLegendSwatch: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 2,
  },
  heatmapLegendLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0e172c',
  },
  heatmapLegendRange: {
    fontSize: 12,
    color: '#475569',
  },
  controlsCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  controlsTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0e172c',
    marginBottom: 16,
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  axisLabel: {
    fontWeight: '800',
    fontSize: 16,
    color: '#0e172c',
    width: 40,
  },
  axisButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  axisButton: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  axisButtonGhost: {
    borderWidth: 2,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  axisButtonText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  axisValue: {
    fontWeight: '700',
    fontSize: 16,
    fontVariant: ['tabular-nums'],
    color: '#0e172c',
    width: 50,
    textAlign: 'right',
  },
});
