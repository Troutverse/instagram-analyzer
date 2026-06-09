'use client';

import { useState } from 'react';
import JSZip from 'jszip';

type AnalysisResult = {
  notFollowingMe: string[];
  imNotFollowing: string[];
  mutual: string[];
} | null;

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<AnalysisResult>(null);
  const [activeTab, setActiveTab] = useState<'notFollowingMe' | 'imNotFollowing'>('notFollowingMe');

  // 아이디 추출기 (href 기반 정밀 추출 + 대소문자 완벽 통일)
  const extractUsernames = (parsedData: any): string[] => {
    try {
      if (!parsedData) return [];
      
      let dataArray = parsedData;
      
      // 껍데기 벗기기
      if (!Array.isArray(parsedData)) {
        if (parsedData.relationships_following) dataArray = parsedData.relationships_following;
        else if (parsedData.relationships_followers) dataArray = parsedData.relationships_followers;
        else {
          const firstArrayKey = Object.keys(parsedData).find(key => Array.isArray(parsedData[key]));
          if (firstArrayKey) dataArray = parsedData[firstArrayKey];
        }
      }

      if (!Array.isArray(dataArray)) return [];

      return dataArray.map((item: any) => {
        // 우선순위 1: 절대 변하지 않는 href(주소)에서 실제 아이디 추출
        if (item.string_list_data && Array.isArray(item.string_list_data) && item.string_list_data.length > 0) {
          const href = item.string_list_data[0].href;
          const value = item.string_list_data[0].value;
          
          if (href) {
            // 정규식: instagram.com/ 또는 instagram.com/_u/ 뒤의 아이디만 뽑아냄
            const matches = href.match(/instagram\.com\/(?:_u\/)?([^/?#]+)/);
            if (matches && matches[1]) return matches[1].toLowerCase();
          }
          // 혹시 href가 없을 경우를 대비해 value 사용
          if (value) return value.toLowerCase();
        }
        
        // 우선순위 2: 최후의 수단으로 title 사용
        if (item.title && typeof item.title === 'string' && item.title.trim() !== '') {
          return item.title.toLowerCase();
        }
        
        return null;
      }).filter(Boolean) as string[]; 
      
    } catch (error) {
      console.error("데이터 추출 오류:", error);
      return [];
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      setIsProcessing(true);

      try {
        const zip = new JSZip();
        const unzipped = await zip.loadAsync(selectedFile);
        
        let followersList: string[] = [];
        let followingList: string[] = [];

        for (const relativePath of Object.keys(unzipped.files)) {
          // 🚨 [핵심 수정] 폴더명의 함정을 피하기 위해 순수 파일명만 추출
          const fileName = relativePath.split('/').pop(); 
          if (!fileName) continue;

          // 정확히 'followers_'로 시작하고 '.json'으로 끝나는 파일만
          if (fileName.startsWith('followers_') && fileName.endsWith('.json')) {
            const content = await unzipped.files[relativePath].async('string');
            const extracted = extractUsernames(JSON.parse(content));
            followersList = [...followersList, ...extracted];
          }
          
          // 정확히 이름이 'following.json'인 파일만
          if (fileName === 'following.json') {
            const content = await unzipped.files[relativePath].async('string');
            const extracted = extractUsernames(JSON.parse(content));
            followingList = [...followingList, ...extracted];
          }
        }

        // F12 개발자 도구 콘솔에서 정확한 숫자를 확인할 수 있습니다.
        console.log(`✅ 정확히 추출된 팔로워: ${followersList.length}명`);
        console.log(`✅ 정확히 추출된 팔로잉: ${followingList.length}명`);

        if (followersList.length > 0 && followingList.length > 0) {
          const followersSet = new Set(followersList);
          const followingSet = new Set(followingList);

          const notFollowingMe = followingList.filter(user => !followersSet.has(user));
          const imNotFollowing = followersList.filter(user => !followingSet.has(user));
          const mutual = followingList.filter(user => followersSet.has(user));

          setResult({ notFollowingMe, imNotFollowing, mutual });
        } else {
          alert(`분석할 데이터를 찾지 못했습니다.\n팔로워: ${followersList.length}명 / 팔로잉: ${followingList.length}명`);
        }
      } catch (error) {
        console.error("파일 처리 중 에러 발생:", error);
        alert("파일을 처리하는 중 문제가 발생했습니다.");
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const resetAnalysis = () => {
    setFile(null);
    setResult(null);
  };

  return (
    <main className="min-h-screen bg-gray-50 flex flex-col items-center py-12 px-4">
      <div className="max-w-2xl w-full space-y-8">
        
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900">인스타그램 맞팔 분석기</h1>
          <p className="mt-2 text-gray-600">안전하게 브라우저에서만 데이터가 처리됩니다.</p>
        </div>

        {!result && (
          <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100">
            <div className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${isProcessing ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-blue-500'}`}>
              <input
                type="file"
                accept=".zip"
                onChange={handleFileChange}
                className="hidden"
                id="file-upload"
                disabled={isProcessing}
              />
              <label htmlFor="file-upload" className={`cursor-pointer flex flex-col items-center space-y-4 ${isProcessing ? 'opacity-50' : ''}`}>
                <div className="bg-blue-50 p-4 rounded-full">
                  <svg className="w-8 h-8 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                </div>
                <div className="text-gray-600">
                  {isProcessing ? (
                    <span className="font-medium text-blue-600">데이터를 분석하는 중입니다...</span>
                  ) : (
                    <span>클릭하여 <span className="font-medium text-blue-600">.zip 파일</span> 업로드</span>
                  )}
                </div>
              </label>
            </div>
          </div>
        )}

        {result && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            
            <div className="flex bg-gray-50 border-b border-gray-100 p-4 text-center">
              <div className="flex-1 border-r border-gray-200">
                <p className="text-sm text-gray-500">나의 팔로워</p>
                <p className="text-xl font-bold text-gray-900">{result.imNotFollowing.length + result.mutual.length}</p>
              </div>
              <div className="flex-1">
                <p className="text-sm text-gray-500">내가 팔로잉</p>
                <p className="text-xl font-bold text-gray-900">{result.notFollowingMe.length + result.mutual.length}</p>
              </div>
            </div>

            <div className="flex border-b border-gray-100">
              <button
                onClick={() => setActiveTab('notFollowingMe')}
                className={`flex-1 py-3 text-sm font-medium ${activeTab === 'notFollowingMe' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
              >
                나를 안 따른 사람 ({result.notFollowingMe.length})
              </button>
              <button
                onClick={() => setActiveTab('imNotFollowing')}
                className={`flex-1 py-3 text-sm font-medium ${activeTab === 'imNotFollowing' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
              >
                내가 안 따른 팬 ({result.imNotFollowing.length})
              </button>
            </div>

            <div className="p-4 max-h-96 overflow-y-auto">
              <ul className="space-y-2">
                {(activeTab === 'notFollowingMe' ? result.notFollowingMe : result.imNotFollowing).map((username, index) => (
                  <li key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                    <span className="font-medium text-gray-800">@{username}</span>
                    <a
                      href={`https://instagram.com/${username}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-blue-500 hover:text-blue-700 font-medium px-3 py-1 bg-white rounded-md border border-gray-200 shadow-sm"
                    >
                      프로필 보기
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            
            <div className="p-4 bg-gray-50 border-t border-gray-100">
              <button
                onClick={resetAnalysis}
                className="w-full py-2 bg-gray-900 text-white rounded-lg font-medium hover:bg-gray-800 transition-colors"
              >
                다른 파일 분석하기
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}