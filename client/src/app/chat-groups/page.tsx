"use client";

import { useState } from 'react';
import { useSocket } from '@/context/SocketContext';
import Navbar from '@/components/Navbar';


export default function ChatPage() {
  const [inputMessage, setInputMessage] = useState('');
  // Để test, bạn nhập ID nhóm vào đây (Chat cá nhân thì nhập ID phòng chat 2 người)
  const [groupId, setGroupId] = useState('1'); 
  
  const { messages, emitEvent, isConnected } = useSocket();

  // Lọc lấy tin nhắn thuộc về phòng chat hiện tại
  const currentRoomMessages = messages.filter(
    (msg) => msg.targetId?.toString() === groupId
  );

  const handleSend = () => {
    if (inputMessage.trim() !== '') {
      emitEvent('CHAT_MSG', { 
        targetId: Number(groupId), 
        content: inputMessage 
      });
      setInputMessage('');
    }
  };
  

  return (
<>

    <div className="max-w-2xl mx-auto border border-gray-200 rounded-xl shadow-lg bg-white overflow-hidden flex flex-col h-[75vh]">
  
      {/* Header */}
      <div className="bg-gray-50 p-4 border-b flex gap-3 items-center">
        <span className="font-semibold text-gray-700">Đang chat ở Phòng (Group ID):</span>
        <input 
          type="number" 
          value={groupId} 
          onChange={e => setGroupId(e.target.value)} 
          className="border p-1 w-20 rounded bg-white text-center font-bold text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-400"
        />
      </div>

      {/* Vùng cuộn tin nhắn */}
      <div className="flex-1 p-4 overflow-y-auto bg-[#e5ddd5] flex flex-col gap-3">
        {currentRoomMessages.map((msg, idx) => {
           // Trong thực tế, bạn so sánh ID người gửi với ID của mình để đổi màu trái/phải
           // Ở đây đang dùng mẫu in ra 1 phía
           return (
             <div key={idx} className="bg-white p-3 rounded-lg shadow-sm self-start max-w-[80%]">
               <span className="text-xs font-bold text-blue-600 block mb-1">
                 {msg.senderName || 'Người dùng'}
               </span>
               <p className="text-gray-800 break-words">{msg.content}</p>
               <span className="text-[10px] text-gray-400 block text-right mt-1">
                 {msg.timestamp}
               </span>
             </div>
           );
        })}
      </div>

      {/* Khung nhập liệu */}
      <div className="p-4 border-t flex gap-2 bg-gray-50">
        <input 
          type="text" 
          value={inputMessage} 
          onChange={(e) => setInputMessage(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          disabled={!isConnected}
          placeholder={isConnected ? "Nhập tin nhắn..." : "Đang chờ kết nối..."}
          className="border border-gray-300 p-2 flex-1 rounded-full focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 px-4 disabled:bg-gray-200"
        />
        <button 
          onClick={handleSend} 
          disabled={!isConnected || inputMessage.trim() === ''}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-full font-semibold transition-colors disabled:bg-blue-300 disabled:cursor-not-allowed"
        >
          Gửi
        </button>
      </div>
    </div>
    </>
  );
}