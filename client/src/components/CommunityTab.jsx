import { useState, useEffect, useRef } from 'react';
import { supabase } from '../supabaseClient';

function CommunityTab({ user, onClose }) {
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'invites'
  const [channels, setChannels] = useState([]);
  const [activeChannel, setActiveChannel] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  
  // Invitations state
  const [invitesReceived, setInvitesReceived] = useState([]);
  const [invitesSent, setInvitesSent] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  
  // Profiles state
  const [profiles, setProfiles] = useState([]);
  
  // Workspaces state
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspace, setActiveWorkspace] = useState(null);
  const [workspaceName, setWorkspaceName] = useState('');
  const [workspaceMembers, setWorkspaceMembers] = useState([]);
  const [showWorkspaceCreateModal, setShowWorkspaceCreateModal] = useState(false);
  const [selectedWorkspaceUsers, setSelectedWorkspaceUsers] = useState([]);

  // Channels creation state
  const [showChannelCreateModal, setShowChannelCreateModal] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelType, setNewChannelType] = useState('channel'); // 'channel' | 'dm'
  const [newChannelDescription, setNewChannelDescription] = useState('');
  const [newChannelPic, setNewChannelPic] = useState('💬');
  const [selectedChannelUsers, setSelectedChannelUsers] = useState([]);

  // WebRTC Call state
  const [isInCall, setIsInCall] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [callMembers, setCallMembers] = useState([]); // List of users in call
  const [streams, setStreams] = useState({}); // email -> MediaStream

  // Co-browsing state
  const [isCoBrowsing, setIsCoBrowsing] = useState(false);
  const [coBrowseUrl, setCoBrowseUrl] = useState('https://www.google.com');
  const [hasControl, setHasControl] = useState(false);
  const [controlGrantList, setControlGrantList] = useState({}); // email -> boolean
  const [coBrowseTabs, setCoBrowseTabs] = useState([]);
  const [coBrowseActiveTabId, setCoBrowseActiveTabId] = useState(null);

  // Refs for WebRTC & Co-browsing
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const pcsRef = useRef({}); // email -> RTCPeerConnection
  const signalingChannelRef = useRef(null);
  const wsRef = useRef(null); // Local WebSocket for co-browsing
  const canvasRef = useRef(null);
  const coBrowseStreamRef = useRef(null); // Canvas MediaStream
  const mousePosRef = useRef({ x: 0.5, y: 0.5 });
  const lastMouseMoveTimeRef = useRef(0);

  const userEmail = user?.email;
  const userId = user?.id;

  // Ref to track active channel for the subscription without re-triggering it
  const activeChannelRef = useRef(activeChannel);
  useEffect(() => {
    activeChannelRef.current = activeChannel;
  }, [activeChannel]);

  // 1. Fetch data on load
  useEffect(() => {
    fetchChannels(true); // pass true to indicate initial load
    fetchWorkspaces();
    fetchInvitations();
    fetchProfiles();

    // Subscribe to messages real-time
    const messagesSubscription = supabase
      .channel('public:channel_messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'channel_messages' }, (payload) => {
        const currentActiveChannel = activeChannelRef.current;
        if (currentActiveChannel && payload.new.channel_id === currentActiveChannel.id) {
          setMessages((prev) => [...prev, payload.new]);
        }
      })
      .subscribe();

    return () => {
      messagesSubscription.unsubscribe();
    };
  }, []); // Run only on mount

  // Re-fetch when user/email becomes available
  useEffect(() => {
    if (userEmail) {
      fetchInvitations();
      fetchWorkspaces();
      fetchChannels();
    }
  }, [userEmail]);

  // Cleanup WebRTC when component unmounts (or tab closes)
  useEffect(() => {
    return () => {
      cleanupCall();
      cleanupCoBrowse();
    };
  }, []);

  // Fetch Profiles
  const fetchProfiles = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('email', { ascending: true });
      if (error) {
        console.error('Error fetching profiles:', error);
      } else if (data) {
        setProfiles(data);
      }
    } catch (err) {
      console.error('fetchProfiles exception:', err);
    }
  };

  // Fetch Channels
  const fetchChannels = async (isInitial = false) => {
    try {
      const { data, error } = await supabase
        .from('community_channels')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) {
        console.error('Error fetching channels:', error);
      } else if (data) {
        setChannels(data);
        if (isInitial && data.length > 0 && !activeChannel) {
          setActiveChannel(data[0]);
        }
      }
    } catch (err) {
      console.error('fetchChannels exception:', err);
    }
  };

  // Fetch Workspaces
  const fetchWorkspaces = async () => {
    try {
      const { data, error } = await supabase
        .from('workspaces')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) {
        console.error('Error fetching workspaces:', error);
      } else if (data) {
        setWorkspaces(data);
      }
    } catch (err) {
      console.error('fetchWorkspaces exception:', err);
    }
  };

  // Fetch Invitations
  const fetchInvitations = async () => {
    if (!userEmail) return;
    try {
      const { data: rec, error: err1 } = await supabase
        .from('community_invitations')
        .select('*')
        .ilike('receiver_email', userEmail)
        .order('created_at', { ascending: false });
      if (err1) {
        console.error('Error fetching received invitations:', err1);
      } else if (rec) {
        setInvitesReceived(rec);
      }

      const { data: sent, error: err2 } = await supabase
        .from('community_invitations')
        .select('*')
        .ilike('sender_email', userEmail)
        .order('created_at', { ascending: false });
      if (err2) {
        console.error('Error fetching sent invitations:', err2);
      } else if (sent) {
        setInvitesSent(sent);
      }
    } catch (err) {
      console.error('fetchInvitations exception:', err);
    }
  };

  // Load Messages for current channel
  useEffect(() => {
    if (!activeChannel) return;
    const loadMessages = async () => {
      const { data, error } = await supabase
        .from('channel_messages')
        .select('*')
        .eq('channel_id', activeChannel.id)
        .order('created_at', { ascending: true });
      if (!error && data) {
        setMessages(data);
      }
    };
    loadMessages();
  }, [activeChannel]);

  // Send Message
  const sendMessage = async () => {
    if (!inputText.trim() || !activeChannel) return;
    const textToSend = inputText;
    setInputText('');

    const { error } = await supabase.from('channel_messages').insert({
      channel_id: activeChannel.id,
      sender_id: userId,
      sender_email: userEmail,
      sender_name: user?.user_metadata?.full_name || userEmail.split('@')[0],
      text: textToSend,
    });
    if (error) {
      console.error('Error sending message:', error);
    }
  };

  // Send Invitation
  const sendInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    if (!userId || !userEmail) {
      alert('You must be signed in to send an invitation.');
      return;
    }
    const emailToInvite = inviteEmail.trim().toLowerCase();

    const { error } = await supabase.from('community_invitations').insert({
      sender_id: userId,
      sender_email: userEmail.toLowerCase(),
      receiver_email: emailToInvite,
      status: 'pending',
    });

    if (error) {
      console.error('Failed to send invitation:', error);
      alert('Failed to send invitation: ' + error.message);
    } else {
      alert('Invitation sent successfully to ' + emailToInvite);
      setInviteEmail('');
      fetchInvitations();
    }
  };

  // Accept Invitation
  const acceptInvite = async (invite) => {
    const { error } = await supabase
      .from('community_invitations')
      .update({ status: 'accepted' })
      .eq('id', invite.id);

    if (error) {
      alert('Failed to accept invite: ' + error.message);
      return;
    }

    // Auto-create a DM channel
    const dmName = `DM: ${invite.sender_email.split('@')[0]}`;
    const { data: channel, error: chErr } = await supabase
      .from('community_channels')
      .insert({
        name: dmName,
        type: 'dm',
        created_by: userId,
      })
      .select()
      .single();

    if (!chErr && channel) {
      // Add memberships
      await supabase.from('channel_members').insert([
        { channel_id: channel.id, user_id: userId, user_email: userEmail },
        { channel_id: channel.id, user_id: invite.sender_id, user_email: invite.sender_email },
      ]);
      fetchChannels();
      setActiveChannel(channel);
    }
    fetchInvitations();
  };

  // Reject Invitation
  const rejectInvite = async (invite) => {
    await supabase
      .from('community_invitations')
      .update({ status: 'rejected' })
      .eq('id', invite.id);
    fetchInvitations();
  };

  // Create workspace
  const createWorkspace = async (e) => {
    e.preventDefault();
    if (!workspaceName.trim()) return;
    if (!userId || !userEmail) {
      alert('You must be signed in to create a workspace.');
      return;
    }

    try {
      const { data, error } = await supabase
        .from('workspaces')
        .insert({
          name: workspaceName.trim(),
          creator_id: userId,
          creator_email: userEmail,
        })
        .select()
        .single();

      if (error) {
        console.error('Failed to create workspace:', error);
        alert('Failed to create workspace: ' + error.message);
        return;
      }

      if (data) {
        // Create channel inside workspace automatically
        const { data: ch, error: chErr } = await supabase
          .from('community_channels')
          .insert({
            name: 'general',
            type: 'channel',
            workspace_id: data.id,
            created_by: userId
          })
          .select()
          .single();

        if (chErr) {
          console.error('Error creating default channel in workspace:', chErr);
        }

        // Add members (creator + selected control users)
        const memberRows = [
          {
            workspace_id: data.id,
            user_id: userId,
            user_email: userEmail,
            has_control: true,
          }
        ];

        selectedWorkspaceUsers.forEach(email => {
          const prof = profiles.find(p => p.email === email);
          if (prof && prof.id !== userId) {
            memberRows.push({
              workspace_id: data.id,
              user_id: prof.id,
              user_email: email,
              has_control: false
            });
          }
        });

        const { error: memErr } = await supabase.from('workspace_members').insert(memberRows);
        if (memErr) {
          console.error('Error adding members to workspace:', memErr);
        }

        setShowWorkspaceCreateModal(false);
        setWorkspaceName('');
        setSelectedWorkspaceUsers([]);
        await fetchWorkspaces();
        if (ch) {
          setChannels((prev) => [...prev, ch]);
          setActiveChannel(ch);
        }
      }
    } catch (err) {
      console.error('Exception creating workspace:', err);
      alert('Failed to create workspace: ' + err.message);
    }
  };

  // Delete workspace
  const deleteWorkspace = async (workspaceId, name) => {
    if (!window.confirm(`Are you sure you want to delete the workspace "${name}"? This will permanently delete the project and all its channels, messages, and saved browser states.`)) {
      return;
    }

    try {
      // 1. Delete channels linked to workspace (which cascade deletes messages/members)
      const { error: chErr } = await supabase
        .from('community_channels')
        .delete()
        .eq('workspace_id', workspaceId);

      if (chErr) {
        console.error('Error deleting workspace channels:', chErr);
      }

      // 2. Delete workspace itself (which cascade deletes workspace_members/browser_state)
      const { error } = await supabase
        .from('workspaces')
        .delete()
        .eq('id', workspaceId);

      if (error) {
        alert('Failed to delete workspace: ' + error.message);
        return;
      }

      // 3. Clear active workspace if it's the deleted one
      if (activeWorkspace?.id === workspaceId) {
        cleanupCoBrowse();
        setActiveWorkspace(null);
        setActiveChannel(null);
      }

      // 4. Reload lists
      fetchWorkspaces();
      fetchChannels();
    } catch (err) {
      console.error('Error deleting workspace:', err);
      alert('An error occurred while deleting the workspace.');
    }
  };

  // Create Channel
  const createChannel = async (e) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;

    const payload = {
      name: newChannelName.trim(),
      type: newChannelType,
      created_by: userId
    };

    if (activeWorkspace) {
      payload.workspace_id = activeWorkspace.id;
    }

    const { data, error } = await supabase
      .from('community_channels')
      .insert(payload)
      .select()
      .single();

    if (error) {
      alert('Failed to create channel: ' + error.message);
    } else if (data) {
      // Add memberships
      const memberRows = [
        { channel_id: data.id, user_id: userId, user_email: userEmail }
      ];

      selectedChannelUsers.forEach(email => {
        const prof = profiles.find(p => p.email === email);
        if (prof) {
          memberRows.push({
            channel_id: data.id,
            user_id: prof.id,
            user_email: email
          });
        }
      });

      await supabase.from('channel_members').insert(memberRows);

      setShowChannelCreateModal(false);
      setNewChannelName('');
      setNewChannelDescription('');
      setNewChannelPic('💬');
      setSelectedChannelUsers([]);
      fetchChannels();
      setActiveChannel(data);
    }
  };

  // ────────────────────────────────────────────────────────
  // WEBRTC CALL SIGNALING & SETUP
  // ────────────────────────────────────────────────────────
  const startCall = async (video = true) => {
    if (!activeChannel && !activeWorkspace) return;
    try {
      setIsInCall(true);
      setIsCamOff(!video);

      // Get local MediaStream
      const stream = await navigator.mediaDevices.getUserMedia({
        video: video ? { width: 640, height: 360 } : false,
        audio: true
      });
      localStreamRef.current = stream;
      setStreams(prev => ({ ...prev, [userEmail]: stream }));

      // Join signaling channel
      const channelId = activeChannel ? activeChannel.id : `ws_${activeWorkspace.id}`;
      signalingChannelRef.current = supabase.channel(`call_signaling_${channelId}`);

      signalingChannelRef.current
        .on('broadcast', { event: 'signal' }, async ({ payload }) => {
          await handleCallSignal(payload);
        })
        .on('broadcast', { event: 'join' }, ({ payload }) => {
          if (payload.email !== userEmail) {
            console.log(`Member joined call: ${payload.email}`);
            initiatePeerConnection(payload.email);
          }
        })
        .on('broadcast', { event: 'leave' }, ({ payload }) => {
          handlePeerDisconnect(payload.email);
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            // Broadcast join
            signalingChannelRef.current.send({
              type: 'broadcast',
              event: 'join',
              payload: { email: userEmail }
            });
          }
        });

    } catch (e) {
      console.error('Failed to get media devices:', e);
      alert('Microphone/Camera access is required to join calls.');
      setIsInCall(false);
    }
  };

  const initiatePeerConnection = async (targetEmail) => {
    if (pcsRef.current[targetEmail]) return;

    console.log(`Creating RTCPeerConnection for target: ${targetEmail}`);
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    });

    pcsRef.current[targetEmail] = pc;

    // Add local tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    // Add shared co-browse canvas track if leader
    if (coBrowseStreamRef.current && isCoBrowsing && isLeader()) {
      coBrowseStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, coBrowseStreamRef.current);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && signalingChannelRef.current) {
        signalingChannelRef.current.send({
          type: 'broadcast',
          event: 'signal',
          payload: {
            from: userEmail,
            to: targetEmail,
            candidate: event.candidate
          }
        });
      }
    };

    pc.ontrack = (event) => {
      console.log(`Received remote track from: ${targetEmail}`);
      const remoteStream = event.streams[0];
      setStreams(prev => ({ ...prev, [targetEmail]: remoteStream }));
    };

    // Polite peer pattern: lexicographically smaller email creates the offer
    if (userEmail < targetEmail) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        signalingChannelRef.current.send({
          type: 'broadcast',
          event: 'signal',
          payload: {
            from: userEmail,
            to: targetEmail,
            sdp: pc.localDescription
          }
        });
      } catch (err) {
        console.error('Error creating SDP offer:', err);
      }
    }
  };

  const handleCallSignal = async (payload) => {
    const { from, to, sdp, candidate } = payload;
    if (to !== userEmail) return;

    let pc = pcsRef.current[from];
    if (!pc) {
      // Create connection
      await initiatePeerConnection(from);
      pc = pcsRef.current[from];
    }

    if (sdp) {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        if (sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          signalingChannelRef.current.send({
            type: 'broadcast',
            event: 'signal',
            payload: {
              from: userEmail,
              to: from,
              sdp: pc.localDescription
            }
          });
        }
      } catch (err) {
        console.error('SDP signaling error:', err);
      }
    } else if (candidate) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('Error adding ICE candidate:', err);
      }
    }
  };

  const handlePeerDisconnect = (email) => {
    console.log(`Member left call: ${email}`);
    if (pcsRef.current[email]) {
      pcsRef.current[email].close();
      delete pcsRef.current[email];
    }
    setStreams(prev => {
      const copy = { ...prev };
      delete copy[email];
      return copy;
    });
  };

  const toggleMute = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleCam = async () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCamOff(!videoTrack.enabled);
      } else if (isCamOff) {
        // Try getting new webcam track
        try {
          const s = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 } });
          const track = s.getVideoTracks()[0];
          localStreamRef.current.addTrack(track);
          // Add to all active peer connections
          Object.values(pcsRef.current).forEach(pc => {
            pc.addTrack(track, localStreamRef.current);
          });
          setIsCamOff(false);
        } catch (e) {}
      }
    }
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      // Stop screen share
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(t => t.stop());
      }
      setIsScreenSharing(false);
      // Re-enable camera track
      if (localStreamRef.current) {
        const camTrack = localStreamRef.current.getVideoTracks()[0];
        if (camTrack) {
          camTrack.enabled = !isCamOff;
          // Replace track in peer connections
          Object.values(pcsRef.current).forEach(pc => {
            const senders = pc.getSenders();
            const sender = senders.find(s => s.track && s.track.kind === 'video');
            if (sender) sender.replaceTrack(camTrack);
          });
        }
      }
    } else {
      // Start screen share
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        screenStreamRef.current = stream;
        setIsScreenSharing(true);

        const screenTrack = stream.getVideoTracks()[0];
        screenTrack.onended = () => {
          toggleScreenShare(); // revert when user stops sharing via browser bar
        };

        // Replace track in peer connections
        Object.values(pcsRef.current).forEach(pc => {
          const senders = pc.getSenders();
          const sender = senders.find(s => s.track && s.track.kind === 'video');
          if (sender) sender.replaceTrack(screenTrack);
        });

        // Update local preview
        setStreams(prev => ({ ...prev, [userEmail]: stream }));

      } catch (err) {
        console.warn('Screen share canceled:', err);
      }
    }
  };

  const leaveCall = () => {
    cleanupCall();
    setIsInCall(false);
  };

  const cleanupCall = () => {
    if (signalingChannelRef.current) {
      signalingChannelRef.current.send({
        type: 'broadcast',
        event: 'leave',
        payload: { email: userEmail }
      });
      signalingChannelRef.current.unsubscribe();
      signalingChannelRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }

    Object.values(pcsRef.current).forEach(pc => pc.close());
    pcsRef.current = {};
    setStreams({});
  };

  // Helper: check if current user is the leader/creator of active workspace
  const isLeader = () => {
    if (!activeWorkspace) return false;
    return activeWorkspace.creator_email === userEmail;
  };

  // ────────────────────────────────────────────────────────
  // CO-BROWSING CLIENT-SERVER ENGINE
  // ────────────────────────────────────────────────────────
  const launchCoBrowsing = () => {
    if (!activeWorkspace) return;
    setIsCoBrowsing(true);

    // Auto-join/start WebRTC call transport to establish peer connection channels
    if (!isInCall) {
      startCall(false);
    }

    if (isLeader()) {
      setHasControl(true);
      // 1. Leader connects to local server Puppeteer controller
      const wsUrl = (import.meta.env.VITE_SERVER_URL || 'ws://localhost:5000').replace(/^http/, 'ws');
      wsRef.current = new WebSocket(wsUrl);

      wsRef.current.onopen = () => {
        wsRef.current.send(JSON.stringify({
          type: 'cobrowse-start',
          workspaceId: activeWorkspace.id
        }));
      };

      wsRef.current.onmessage = (event) => {
        const payload = JSON.parse(event.data);
        if (payload.type === 'cobrowse-frame') {
          // Draw JPEG frame to canvas
          drawFrame(payload.frame);
        } else if (payload.type === 'cobrowse-url-changed') {
          setCoBrowseUrl(payload.url);
          if (signalingChannelRef.current) {
            signalingChannelRef.current.send({
              type: 'broadcast',
              event: 'signal',
              payload: {
                from: userEmail,
                cobrowseUrlChanged: payload.url
              }
            });
          }
        } else if (payload.type === 'cobrowse-tabs-changed') {
          setCoBrowseTabs(payload.tabs);
          setCoBrowseActiveTabId(payload.activeTabId);
          const activeTab = payload.tabs.find(t => t.id === payload.activeTabId);
          if (activeTab) {
            setCoBrowseUrl(activeTab.url);
          }
          if (signalingChannelRef.current) {
            signalingChannelRef.current.send({
              type: 'broadcast',
              event: 'signal',
              payload: {
                from: userEmail,
                cobrowseTabsChanged: {
                  tabs: payload.tabs,
                  activeTabId: payload.activeTabId
                }
              }
            });
          }
        }
      };

      // Register canvas capture to WebRTC Call stream track
      setTimeout(() => {
        const canvas = canvasRef.current;
        if (canvas) {
          const stream = canvas.captureStream(30); // Capture at 30 FPS
          coBrowseStreamRef.current = stream;

          // Add canvas stream track to call peer connections so members see it
          Object.values(pcsRef.current).forEach(pc => {
            stream.getTracks().forEach(track => {
              pc.addTrack(track, stream);
            });
          });
        }
      }, 1000);
    } else {
      // 2. Member connects to workspace signaling to send inputs to leader
      setHasControl(false);
      // Wait for leader to grant control or stream
    }

    // Subscribe to workspace RLS & state details
    fetchWorkspaceMembers();
  };

  const drawFrame = (base64) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.src = 'data:image/jpeg;base64,' + base64;
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
  };

  const fetchWorkspaceMembers = async () => {
    if (!activeWorkspace) return;
    const { data } = await supabase
      .from('workspace_members')
      .select('*')
      .eq('workspace_id', activeWorkspace.id);
    if (data) {
      setWorkspaceMembers(data);
      const grants = {};
      data.forEach(m => {
        grants[m.user_email] = m.has_control;
        if (m.user_email === userEmail) {
          setHasControl(m.has_control);
        }
      });
      setControlGrantList(grants);
    }
  };

  const toggleMemberControl = async (email, val) => {
    if (!isLeader() || !activeWorkspace) return;
    
    // Update DB
    const { error } = await supabase
      .from('workspace_members')
      .update({ has_control: val })
      .eq('workspace_id', activeWorkspace.id)
      .eq('user_email', email);

    if (!error) {
      setControlGrantList(prev => ({ ...prev, [email]: val }));
      // Broadcast control state change over call signaling
      if (signalingChannelRef.current) {
        signalingChannelRef.current.send({
          type: 'broadcast',
          event: 'signal',
          payload: {
            from: userEmail,
            to: email,
            controlGranted: val
          }
        });
      }
    }
  };

  // Signal handlers for control delegation and co-browse sync
  useEffect(() => {
    if (!signalingChannelRef.current) return;
    
    const controlSignalSub = signalingChannelRef.current.on('broadcast', { event: 'signal' }, ({ payload }) => {
      if (payload.to === userEmail && payload.controlGranted !== undefined) {
        setHasControl(payload.controlGranted);
      }

      // Sync co-browse URL and tabs for members
      if (!isLeader()) {
        if (payload.cobrowseUrlChanged !== undefined) {
          setCoBrowseUrl(payload.cobrowseUrlChanged);
        }
        if (payload.cobrowseTabsChanged !== undefined) {
          setCoBrowseTabs(payload.cobrowseTabsChanged.tabs);
          setCoBrowseActiveTabId(payload.cobrowseTabsChanged.activeTabId);
          const activeTab = payload.cobrowseTabsChanged.tabs.find(t => t.id === payload.cobrowseTabsChanged.activeTabId);
          if (activeTab) {
            setCoBrowseUrl(activeTab.url);
          }
        }
      }
    });

    return () => {
      // clean up listener
    };
  }, [isInCall, activeWorkspace]);

  const handleCanvasInteraction = (type, e) => {
    if (!hasControl || !activeWorkspace) return;

    if (type === 'mousemove') {
      const now = Date.now();
      if (now - lastMouseMoveTimeRef.current < 40) { // Max 25 events per second
        return;
      }
      lastMouseMoveTimeRef.current = now;
    }

    let eventPayload;
    if (type === 'scroll') {
      e.preventDefault();
      const target = e.target;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      eventPayload = {
        type: 'cobrowse-input',
        workspaceId: activeWorkspace.id,
        inputType: 'scroll',
        data: { deltaY: e.deltaY, x, y }
      };
    } else {
      const target = e.target;
      if (!target) return;
      
      const rect = target.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;

      // Update cursor position locally if leader is moving/interacting
      if (isLeader()) {
        mousePosRef.current = { x, y };
      }

      eventPayload = {
        type: 'cobrowse-input',
        workspaceId: activeWorkspace.id,
        inputType: type,
        data: { x, y }
      };
    }

    if (isLeader()) {
      if (wsRef.current && wsRef.current.readyState === 1) {
        wsRef.current.send(JSON.stringify(eventPayload));
      }
    } else {
      // Member sends coordinates to leader via Supabase Broadcast
      if (signalingChannelRef.current) {
        signalingChannelRef.current.send({
          type: 'broadcast',
          event: 'signal',
          payload: {
            from: userEmail,
            to: activeWorkspace.creator_email,
            relayInput: eventPayload
          }
        });
      }
    }
  };

  // Relaying inputs from member to leader server
  useEffect(() => {
    if (!isLeader() || !signalingChannelRef.current) return;

    const inputRelaySub = signalingChannelRef.current.on('broadcast', { event: 'signal' }, ({ payload }) => {
      if (payload.to === userEmail && payload.relayInput) {
        const fromEmail = payload.from;
        if (controlGrantList[fromEmail]) { // check if granted control
          // Update cursor position ref
          if (payload.relayInput.data && payload.relayInput.data.x !== undefined) {
            mousePosRef.current = { x: payload.relayInput.data.x, y: payload.relayInput.data.y };
          }
          if (wsRef.current && wsRef.current.readyState === 1) {
            wsRef.current.send(JSON.stringify(payload.relayInput));
          }
        }
      }
    });

    return () => {
      // clean up relay handler
    };
  }, [controlGrantList, isInCall]);

  // Listen to keyboard inputs globally when co-browsing and having control
  useEffect(() => {
    if (!isCoBrowsing || !hasControl || !activeWorkspace) return;

    const handleGlobalKeyDown = (e) => {
      // Ignore keypresses if typing in input fields
      const tagName = e.target.tagName.toLowerCase();
      if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
        return;
      }

      if (['Backspace', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) || e.key.length === 1) {
        e.preventDefault();
      }

      const payload = {
        type: 'cobrowse-input',
        workspaceId: activeWorkspace.id,
        inputType: e.key.length === 1 ? 'type' : 'key',
        data: e.key.length === 1 ? { text: e.key } : { key: e.key }
      };

      if (isLeader()) {
        if (wsRef.current && wsRef.current.readyState === 1) {
          wsRef.current.send(JSON.stringify(payload));
        }
      } else {
        if (signalingChannelRef.current) {
          signalingChannelRef.current.send({
            type: 'broadcast',
            event: 'signal',
            payload: {
              from: userEmail,
              to: activeWorkspace.creator_email,
              relayInput: payload
            }
          });
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isCoBrowsing, hasControl, activeWorkspace, userEmail]);

  const handleUrlNavigate = (url) => {
    if (!hasControl || !activeWorkspace) return;
    
    const payload = {
      type: 'cobrowse-input',
      workspaceId: activeWorkspace.id,
      inputType: 'navigate',
      data: { url }
    };

    if (isLeader()) {
      if (wsRef.current && wsRef.current.readyState === 1) {
        wsRef.current.send(JSON.stringify(payload));
      }
    } else {
      if (signalingChannelRef.current) {
        signalingChannelRef.current.send({
          type: 'broadcast',
          event: 'signal',
          payload: {
            from: userEmail,
            to: activeWorkspace.creator_email,
            relayInput: payload
          }
        });
      }
    }
  };

  const handleTabSwitch = (tabId) => {
    if (!hasControl || !activeWorkspace) return;
    
    // Instantly switch tab locally for a snappy, lag-free user experience
    setCoBrowseActiveTabId(tabId);
    const targetTab = coBrowseTabs.find(t => t.id === tabId);
    if (targetTab) {
      setCoBrowseUrl(targetTab.url);
    }

    const payload = {
      type: 'cobrowse-input',
      workspaceId: activeWorkspace.id,
      inputType: 'tab-switch',
      data: { tabId }
    };
    sendPayloadOrRelay(payload);
  };

  const handleTabClose = (tabId) => {
    if (!hasControl || !activeWorkspace) return;
    const payload = {
      type: 'cobrowse-input',
      workspaceId: activeWorkspace.id,
      inputType: 'tab-close',
      data: { tabId }
    };
    sendPayloadOrRelay(payload);
  };

  const handleTabNew = () => {
    if (!hasControl || !activeWorkspace) return;
    const payload = {
      type: 'cobrowse-input',
      workspaceId: activeWorkspace.id,
      inputType: 'tab-new',
      data: {}
    };
    sendPayloadOrRelay(payload);
  };

  const sendPayloadOrRelay = (payload) => {
    if (isLeader()) {
      if (wsRef.current && wsRef.current.readyState === 1) {
        wsRef.current.send(JSON.stringify(payload));
      }
    } else {
      if (signalingChannelRef.current) {
        signalingChannelRef.current.send({
          type: 'broadcast',
          event: 'signal',
          payload: {
            from: userEmail,
            to: activeWorkspace.creator_email,
            relayInput: payload
          }
        });
      }
    }
  };

  const cleanupCoBrowse = () => {
    if (wsRef.current) {
      wsRef.current.send(JSON.stringify({
        type: 'cobrowse-stop',
        workspaceId: activeWorkspace?.id
      }));
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsCoBrowsing(false);
    leaveCall();
  };

  return (
    <div className="community-container">
      {/* 1. Left Channel Sidebar */}
      <div className="community-sidebar">
        <div className="community-sidebar-header">
          <h3>Community Space</h3>
          <button 
            className="community-section-add-btn" 
            onClick={() => setShowInviteModal(true)}
            title="Invite User"
            style={{ marginLeft: 'auto', marginRight: '6px' }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
          </button>
          <button 
            className="community-section-add-btn" 
            onClick={() => setActiveTab(activeTab === 'chat' ? 'invites' : 'chat')}
            title="Manage Invitations"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <line x1="19" y1="8" x2="19" y2="14"></line>
              <line x1="16" y1="11" x2="22" y2="11"></line>
            </svg>
          </button>
        </div>

        <div className="community-sidebar-scroll">
          {/* Workspaces Section */}
          <div className="community-section-title">
            <span>Workspaces</span>
            <button className="community-section-add-btn" onClick={() => setShowWorkspaceCreateModal(true)} title="Create Workspace">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </button>
          </div>
          {workspaces.map(w => (
            <div 
              key={w.id} 
              className={`community-sidebar-item ${activeWorkspace?.id === w.id ? 'active' : ''}`}
              onClick={() => {
                setActiveWorkspace(w);
                setActiveChannel(null);
              }}
            >
              <span className="community-sidebar-item-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="9" rx="1"></rect><rect x="14" y="3" width="7" height="5" rx="1"></rect><rect x="14" y="12" width="7" height="9" rx="1"></rect><rect x="3" y="16" width="7" height="5" rx="1"></rect></svg>
              </span>
              <span className="community-sidebar-item-text">{w.name}</span>
              {w.creator_email === userEmail && (
                <button 
                  className="workspace-delete-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteWorkspace(w.id, w.name);
                  }}
                  title="Delete Workspace"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    <line x1="10" y1="11" x2="10" y2="17"></line>
                    <line x1="14" y1="11" x2="14" y2="17"></line>
                  </svg>
                </button>
              )}
            </div>
          ))}

          {/* Channels Section */}
          <div className="community-section-title">
            <span>Channels</span>
            <button className="community-section-add-btn" onClick={() => setShowChannelCreateModal(true)} title="Create Channel">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </button>
          </div>
          {channels.filter(c => c.workspace_id === (activeWorkspace?.id || null) && c.type === 'channel').map(c => (
            <div 
              key={c.id} 
              className={`community-sidebar-item ${activeChannel?.id === c.id ? 'active' : ''}`}
              onClick={() => setActiveChannel(c)}
              title={c.description || 'No description'}
            >
              <span className="community-sidebar-item-icon" style={{ fontSize: '1.1rem' }}>{c.pic || '#'}</span>
              <span className="community-sidebar-item-text">{c.name}</span>
            </div>
          ))}

          {/* Direct Messages Section */}
          <div className="community-section-title">
            <span>Direct Messages</span>
          </div>
          {channels.filter(c => c.type === 'dm').map(c => (
            <div 
              key={c.id} 
              className={`community-sidebar-item ${activeChannel?.id === c.id ? 'active' : ''}`}
              onClick={() => {
                setActiveChannel(c);
                setActiveWorkspace(null);
              }}
            >
              <span className="community-sidebar-item-icon">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
              </span>
              <span className="community-sidebar-item-text">{c.name.replace('DM: ', '')}</span>
            </div>
          ))}
        </div>

        {/* Sidebar Footer User Info */}
        <div className="community-sidebar-footer">
          <div className="community-user-avatar">
            {userEmail[0].toUpperCase()}
          </div>
          <div className="community-user-info">
            <span className="community-user-name">{user?.user_metadata?.full_name || userEmail.split('@')[0]}</span>
            <span className="community-user-email">{userEmail}</span>
          </div>
        </div>
      </div>

      {/* 2. Main Content Board */}
      <div className="community-main-chat">
        {activeTab === 'invites' ? (
          /* Invitations View */
          <div style={{ padding: '40px', overflowY: 'auto', flex: 1 }}>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '24px', color: '#fff' }}>Email Invitations</h2>
            
            {/* Invite Form */}
            <form onSubmit={sendInvite} style={{ display: 'flex', gap: '12px', marginBottom: '40px', maxWidth: '500px' }}>
              <input 
                type="email" 
                placeholder="Enter user email..." 
                className="community-text-input" 
                value={inviteEmail} 
                onChange={(e) => setInviteEmail(e.target.value)} 
                required 
                style={{ flex: 1 }}
              />
              <button type="submit" className="community-btn primary">Send Invite</button>
            </form>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#fff', marginBottom: '12px' }}>Received Invitations</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '40px' }}>
              {invitesReceived.filter(i => i.status === 'pending').map(i => (
                <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--border-color)', padding: '12px 20px', borderRadius: '12px' }}>
                  <span style={{ fontSize: '0.92rem' }}>From: <strong>{i.sender_email}</strong></span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="community-btn primary" onClick={() => acceptInvite(i)} style={{ padding: '6px 14px', fontSize: '0.85rem' }}>Accept</button>
                    <button className="community-btn secondary" onClick={() => rejectInvite(i)} style={{ padding: '6px 14px', fontSize: '0.85rem' }}>Reject</button>
                  </div>
                </div>
              ))}
              {invitesReceived.filter(i => i.status === 'pending').length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.9rem' }}>No pending invitations</div>
              )}
            </div>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#fff', marginBottom: '12px' }}>Sent Invitations</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {invitesSent.map(i => (
                <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255, 255, 255, 0.01)', border: '1px solid var(--border-color)', padding: '12px 20px', borderRadius: '12px', opacity: 0.8 }}>
                  <span style={{ fontSize: '0.92rem' }}>To: <strong>{i.receiver_email}</strong></span>
                  <span style={{ fontSize: '0.82rem', textTransform: 'capitalize', color: i.status === 'accepted' ? '#10b981' : i.status === 'rejected' ? '#ef4444' : '#f59e0b' }}>{i.status}</span>
                </div>
              ))}
              {invitesSent.length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.9rem' }}>No invitations sent yet</div>
              )}
            </div>
          </div>
        ) : (
          /* Normal Active Channel View (Chat & Call Panels) */
          <>
            <div className="community-chat-header">
              <div className="community-header-left">
                <span className="community-header-title">
                  {activeWorkspace && !activeChannel ? `[${activeWorkspace.name}] Workspace` : ''}
                  {activeWorkspace && activeChannel ? `[${activeWorkspace.name}] # ${activeChannel.name}` : ''}
                  {!activeWorkspace && activeChannel ? `# ${activeChannel.name.replace('DM: ', '')}` : ''}
                  {!activeWorkspace && !activeChannel ? 'Select a workspace or channel' : ''}
                </span>
              </div>
              <div className="community-header-right">
                {activeChannel && (
                  <>
                    <button 
                      className={`community-header-btn ${isInCall ? 'disabled' : ''}`} 
                      onClick={() => !isInCall && startCall(false)}
                      style={{ opacity: isInCall ? 0.5 : 1, cursor: isInCall ? 'not-allowed' : 'pointer' }}
                      title={isInCall ? "You are already in a call" : "Start Voice Call"}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                      Voice Call
                    </button>
                    <button 
                      className={`community-header-btn ${isInCall ? 'disabled' : ''}`} 
                      onClick={() => !isInCall && startCall(true)}
                      style={{ opacity: isInCall ? 0.5 : 1, cursor: isInCall ? 'not-allowed' : 'pointer' }}
                      title={isInCall ? "You are already in a call" : "Start Video Call"}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
                      Video Call
                    </button>
                  </>
                )}

                {activeWorkspace && !activeChannel && !isCoBrowsing && (
                  <button className="community-header-btn" onClick={launchCoBrowsing}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
                    Co-Browsing
                  </button>
                )}
                
                {isCoBrowsing && (
                  <button className="community-header-btn danger" onClick={cleanupCoBrowse} title="End active co-browsing session">
                    Stop Co-Browsing
                  </button>
                )}
                
                {isInCall && !isCoBrowsing && activeChannel && (
                  <button className="community-header-btn danger" onClick={leaveCall} title="End active call">
                    End Call
                  </button>
                )}
              </div>
            </div>

            {/* 1. Dedicated Workspace View */}
            {activeWorkspace && !activeChannel ? (
              isCoBrowsing ? (
                <div className="cobrowse-view">
                {coBrowseTabs.length > 0 && (
                  <div className="cobrowse-tabs-bar app-tabs-list" style={{ flex: 'none', position: 'relative', height: '38px', margin: 0, paddingLeft: '8px', borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                    {coBrowseTabs.map(tab => {
                      const isActive = coBrowseActiveTabId === tab.id;
                      return (
                        <div 
                          key={tab.id} 
                          className={`app-tab ${isActive ? 'active' : ''}`}
                          onClick={() => handleTabSwitch(tab.id)}
                          style={{ cursor: 'pointer', height: '32px' }}
                        >
                          <span className="app-tab-icon">
                            <svg 
                              width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                            >
                              <circle cx="12" cy="12" r="10"></circle>
                              <line x1="2" y1="12" x2="22" y2="12"></line>
                              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                            </svg>
                          </span>
                          <span className="app-tab-title" title={tab.title || 'New Tab'}>
                            {tab.title || 'New Tab'}
                          </span>
                          {coBrowseTabs.length > 1 && (
                            <button 
                              className="app-tab-close-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTabClose(tab.id);
                              }}
                              title="Close Tab"
                            >
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                <line x1="18" y1="6" x2="6" y2="18"></line>
                                <line x1="6" y1="6" x2="18" y2="18"></line>
                              </svg>
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <button 
                      className="app-add-tab-btn" 
                      onClick={handleTabNew}
                      title="New Tab"
                      disabled={!hasControl}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                      </svg>
                    </button>
                  </div>
                )}
                <div className="cobrowse-header browser-header">
                  <button className="cobrowse-nav-btn browser-nav-btn" onClick={() => handleCanvasInteraction('back', {})} disabled={!hasControl} title="Back">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="19" y1="12" x2="5" y2="12"></line>
                      <polyline points="12 19 5 12 12 5"></polyline>
                    </svg>
                  </button>
                  <button className="cobrowse-nav-btn browser-nav-btn" onClick={() => handleCanvasInteraction('forward', {})} disabled={!hasControl} title="Forward">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                      <polyline points="12 5 19 12 12 19"></polyline>
                    </svg>
                  </button>
                  <button className="cobrowse-nav-btn browser-nav-btn" onClick={() => handleCanvasInteraction('reload', {})} disabled={!hasControl} title="Reload">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M23 4v6h-6"></path>
                      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                    </svg>
                  </button>
                  <div className="browser-url-bar" style={{ display: 'flex', alignItems: 'center', gap: '8px', position: 'relative' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    <input 
                      type="text" 
                      className="cobrowse-url-bar" 
                      value={coBrowseUrl} 
                      onChange={(e) => setCoBrowseUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleUrlNavigate(e.target.value);
                        }
                      }}
                      disabled={!hasControl}
                      style={{
                        flex: 1,
                        background: 'transparent',
                        border: 'none',
                        outline: 'none',
                        color: '#e8eaed',
                        fontSize: '0.82rem',
                        padding: 0
                      }}
                    />
                  </div>
                </div>
                <div className="cobrowse-viewport">
                  {!isLeader() ? (
                    <video
                      ref={(el) => {
                        if (el && activeWorkspace && streams[activeWorkspace.creator_email]) {
                          el.srcObject = streams[activeWorkspace.creator_email];
                        }
                      }}
                      autoPlay
                      playsInline
                      className={`cobrowse-canvas ${hasControl ? 'has-control' : ''}`}
                      onClick={(e) => handleCanvasInteraction('click', e)}
                      onMouseDown={(e) => handleCanvasInteraction('mousedown', e)}
                      onMouseUp={(e) => handleCanvasInteraction('mouseup', e)}
                      onMouseMove={(e) => handleCanvasInteraction('mousemove', e)}
                      onWheel={(e) => handleCanvasInteraction('scroll', e)}
                      style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
                    />
                  ) : (
                    <canvas 
                      ref={canvasRef} 
                      width={1920} 
                      height={1080} 
                      className={`cobrowse-canvas ${hasControl ? 'has-control' : ''}`}
                      onClick={(e) => handleCanvasInteraction('click', e)}
                      onMouseDown={(e) => handleCanvasInteraction('mousedown', e)}
                      onMouseUp={(e) => handleCanvasInteraction('mouseup', e)}
                      onMouseMove={(e) => handleCanvasInteraction('mousemove', e)}
                      onWheel={(e) => handleCanvasInteraction('scroll', e)}
                    />
                  )}
                  <div className="cobrowse-overlay-status">
                    <div className={`cobrowse-status-dot ${!hasControl ? 'no-control' : ''}`} />
                    {hasControl ? 'Control Granted' : 'View Only'}
                  </div>

                  {isLeader() && (
                    <div className="cobrowse-control-drawer">
                      <div className="cobrowse-drawer-header">Grant Control</div>
                      <div className="cobrowse-drawer-list">
                        {workspaceMembers.filter(m => m.user_email !== userEmail).map(m => (
                          <div key={m.id} className="cobrowse-drawer-item">
                            <span>{m.user_email.split('@')[0]}</span>
                            <label className="switch-control">
                              <input 
                                type="checkbox" 
                                checked={controlGrantList[m.user_email] || false}
                                onChange={(e) => toggleMemberControl(m.user_email, e.target.checked)}
                              />
                              <span className="slider-round" />
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {isInCall && (
                    <div className="call-controls" style={{
                      position: 'absolute',
                      bottom: '24px',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      zIndex: 1000,
                      background: 'rgba(28, 28, 30, 0.85)',
                      padding: '8px',
                      borderRadius: '16px',
                      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
                      backdropFilter: 'blur(12px)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      display: 'flex',
                      gap: '12px'
                    }}>
                      <button className={`call-control-btn ${isMuted ? 'active' : ''}`} onClick={toggleMute} title={isMuted ? "Unmute Mic" : "Mute Mic"}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v1a7 7 0 0 1-14 0v-1"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
                      </button>
                      <button className={`call-control-btn ${isCamOff ? 'active' : ''}`} onClick={toggleCam} title={isCamOff ? "Turn Cam On" : "Turn Cam Off"}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
                      </button>
                      <button className={`call-control-btn ${isScreenSharing ? 'active' : ''}`} onClick={toggleScreenShare} title="Share Screen">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                      </button>
                      <button className="call-control-btn leave" onClick={leaveCall} title="Leave Call">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.68 22.31A17.9 17.9 0 0 1 2.3 13.9a17.89 17.89 0 0 1 0-8.63C2.81 4.11 4.12 2 6.13 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L9.9 9.9c1.9 3.3 4.6 6 7.9 7.9l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 18.82v3a2 2 0 0 1-2.18 2 18.79 18.79 0 0 1-9.14-3.51z" fill="currentColor"></path></svg>
                      </button>
                    </div>
                  )}
                </div>
              </div>
              ) : (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                  <div style={{ textAlign: 'center' }}>
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginBottom: '16px', opacity: 0.5 }}><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
                    <h2 style={{ color: '#fff', marginBottom: '8px', fontSize: '1.5rem', fontWeight: 600 }}>{activeWorkspace.name}</h2>
                    <p style={{ opacity: 0.8, fontSize: '0.95rem' }}>Click "Co-Browsing" to start a shared browser session with your team.</p>
                  </div>
                </div>
              )
            ) : (
              /* 2. Dedicated Channel & DM View (Chat & Call Panels) */
              <>
                {/* A. WebRTC Video Call Panel */}
                {isInCall && !isCoBrowsing && (
                  <div className="call-container">
                    <div className="call-grid">
                      {Object.entries(streams).map(([email, stream]) => {
                        const isLocal = email === userEmail;
                        return (
                          <div key={email} className="video-card">
                            <video 
                              ref={(el) => {
                                if (el && stream) el.srcObject = stream;
                              }}
                              autoPlay 
                              playsInline 
                              muted={isLocal} 
                            />
                            <div className="video-card-name">
                              {email === userEmail ? `${email.split('@')[0]} (You)` : email.split('@')[0]}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="call-controls">
                      <button className={`call-control-btn ${isMuted ? 'active' : ''}`} onClick={toggleMute} title={isMuted ? "Unmute Mic" : "Mute Mic"}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v1a7 7 0 0 1-14 0v-1"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
                      </button>
                      <button className={`call-control-btn ${isCamOff ? 'active' : ''}`} onClick={toggleCam} title={isCamOff ? "Turn Cam On" : "Turn Cam Off"}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
                      </button>
                      <button className={`call-control-btn ${isScreenSharing ? 'active' : ''}`} onClick={toggleScreenShare} title="Share Screen">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                      </button>
                      <button className="call-control-btn leave" onClick={leaveCall} title="Leave Call">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.68 22.31A17.9 17.9 0 0 1 2.3 13.9a17.89 17.89 0 0 1 0-8.63C2.81 4.11 4.12 2 6.13 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L9.9 9.9c1.9 3.3 4.6 6 7.9 7.9l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 18.82v3a2 2 0 0 1-2.18 2 18.79 18.79 0 0 1-9.14-3.51z" fill="currentColor"></path></svg>
                      </button>
                    </div>
                  </div>
                )}
                
                <div className="community-messages-list">
                  {messages.map(m => {
                    const isSelf = m.sender_email === userEmail;
                    return (
                      <div key={m.id} className={`community-message-row ${isSelf ? 'self' : ''}`}>
                        {!isSelf && (
                          <div className="community-user-avatar" style={{ width: '28px', height: '28px', fontSize: '0.75rem', marginRight: '6px' }}>
                            {m.sender_email[0].toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="community-message-bubble">
                            {m.text}
                          </div>
                          <div className="community-message-meta">
                            <span>{m.sender_name}</span>
                            <span>&bull;</span>
                            <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {messages.length === 0 && (
                    <div style={{ margin: 'auto', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      Start the conversation by typing a message below!
                    </div>
                  )}
                </div>

                <div className="input-area" style={{ pointerEvents: 'auto', padding: '16px 20px', background: 'rgba(20,20,24,0.4)', borderTop: '1px solid var(--border-color)' }}>
                  <div className="input-box" style={{ maxWidth: '100%' }}>
                    <input 
                      type="text" 
                      placeholder="Send message..." 
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          sendMessage();
                        }
                      }}
                      style={{ paddingLeft: '14px' }}
                    />
                    <button className="send-btn" onClick={sendMessage} disabled={!inputText.trim()}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* 3. Create Workspace Modal */}
      {showWorkspaceCreateModal && (
        <div className="community-modal-backdrop" onClick={() => setShowWorkspaceCreateModal(false)}>
          <div className="community-modal-card" onClick={e => e.stopPropagation()}>
            <div className="community-modal-header">
              <h4>Create Workspace Project</h4>
              <button className="community-modal-close-btn" onClick={() => setShowWorkspaceCreateModal(false)}>X</button>
            </div>
            <form onSubmit={createWorkspace}>
              <div className="community-modal-body" style={{ maxHeight: '350px', overflowY: 'auto' }}>
                <div className="community-input-group">
                  <label>Project Name</label>
                  <input 
                    type="text" 
                    className="community-text-input" 
                    placeholder="e.g. Business Research" 
                    value={workspaceName} 
                    onChange={e => setWorkspaceName(e.target.value)}
                    required
                  />
                </div>
                <div className="community-input-group">
                  <label>Select Access Control Users</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '160px', overflowY: 'auto', background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    {profiles.filter(p => p.email !== userEmail).map(p => (
                      <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem' }}>
                        <input 
                          type="checkbox" 
                          checked={selectedWorkspaceUsers.includes(p.email)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedWorkspaceUsers([...selectedWorkspaceUsers, p.email]);
                            } else {
                              setSelectedWorkspaceUsers(selectedWorkspaceUsers.filter(u => u !== p.email));
                            }
                          }}
                        />
                        {p.full_name || p.email.split('@')[0]} ({p.email})
                      </label>
                    ))}
                    {profiles.filter(p => p.email !== userEmail).length === 0 && (
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontStyle: 'italic' }}>No other registered profiles yet</div>
                    )}
                  </div>
                </div>
              </div>
              <div className="community-modal-footer">
                <button type="button" className="community-btn secondary" onClick={() => setShowWorkspaceCreateModal(false)}>Cancel</button>
                <button type="submit" className="community-btn primary">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Create Channel Modal */}
      {showChannelCreateModal && (
        <div className="community-modal-backdrop" onClick={() => setShowChannelCreateModal(false)}>
          <div className="community-modal-card" onClick={e => e.stopPropagation()}>
            <div className="community-modal-header">
              <h4>Create Channel</h4>
              <button className="community-modal-close-btn" onClick={() => setShowChannelCreateModal(false)}>X</button>
            </div>
            <form onSubmit={createChannel}>
              <div className="community-modal-body" style={{ maxHeight: '450px', overflowY: 'auto' }}>
                <div className="community-input-group">
                  <label>Channel Name</label>
                  <input 
                    type="text" 
                    className="community-text-input" 
                    placeholder="e.g. market-trends" 
                    value={newChannelName} 
                    onChange={e => setNewChannelName(e.target.value)}
                    required
                  />
                </div>
                <div className="community-input-group">
                  <label>Description</label>
                  <input 
                    type="text" 
                    className="community-text-input" 
                    placeholder="What is this channel about?" 
                    value={newChannelDescription} 
                    onChange={e => setNewChannelDescription(e.target.value)}
                  />
                </div>
                <div className="community-input-group">
                  <label>Type</label>
                  <select 
                    className="community-text-input" 
                    value={newChannelType} 
                    onChange={e => setNewChannelType(e.target.value)}
                    style={{ background: '#1e1e24' }}
                  >
                    <option value="channel">Text Channel</option>
                    <option value="dm">Direct Message Thread</option>
                  </select>
                </div>
                <div className="community-input-group">
                  <label>Pick Emoji Icon</label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    {['💬', '🚀', '📢', '💡', '🔬', '📈', '🎮', '❤️', '🧠', '⚙️', '🔥'].map(emoji => (
                      <button
                        key={emoji}
                        type="button"
                        style={{
                          fontSize: '1.25rem',
                          background: newChannelPic === emoji ? 'var(--accent-color)' : 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '6px',
                          borderRadius: '6px',
                          transition: 'all 0.15s'
                        }}
                        onClick={() => setNewChannelPic(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="community-input-group">
                  <label>Add Users to Channel</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '160px', overflowY: 'auto', background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    {profiles.filter(p => p.email !== userEmail).map(p => (
                      <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem' }}>
                        <input 
                          type="checkbox" 
                          checked={selectedChannelUsers.includes(p.email)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedChannelUsers([...selectedChannelUsers, p.email]);
                            } else {
                              setSelectedChannelUsers(selectedChannelUsers.filter(u => u !== p.email));
                            }
                          }}
                        />
                        {p.full_name || p.email.split('@')[0]} ({p.email})
                      </label>
                    ))}
                    {profiles.filter(p => p.email !== userEmail).length === 0 && (
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontStyle: 'italic' }}>No other registered profiles yet</div>
                    )}
                  </div>
                </div>
              </div>
              <div className="community-modal-footer">
                <button type="button" className="community-btn secondary" onClick={() => setShowChannelCreateModal(false)}>Cancel</button>
                <button type="submit" className="community-btn primary">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Invite User Modal (+ button) */}
      {showInviteModal && (
        <div className="community-modal-backdrop" onClick={() => setShowInviteModal(false)}>
          <div className="community-modal-card" onClick={e => e.stopPropagation()}>
            <div className="community-modal-header">
              <h4>Invite User to Community</h4>
              <button className="community-modal-close-btn" onClick={() => setShowInviteModal(false)}>X</button>
            </div>
            <form onSubmit={async (e) => {
              await sendInvite(e);
              setShowInviteModal(false);
            }}>
              <div className="community-modal-body">
                <div className="community-input-group">
                  <label>User Email ID</label>
                  <input 
                    type="email" 
                    className="community-text-input" 
                    placeholder="user@example.com" 
                    value={inviteEmail} 
                    onChange={e => setInviteEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="community-modal-footer">
                <button type="button" className="community-btn secondary" onClick={() => setShowInviteModal(false)}>Cancel</button>
                <button type="submit" className="community-btn primary">Send Invitation</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CommunityTab;
