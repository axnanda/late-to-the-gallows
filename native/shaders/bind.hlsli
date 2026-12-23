// Included by every shader. One big table holds every texture and buffer; constants carry the numbers. Shader model 6.4: no mesh shaders, no ray tracing, no 16-bit.
#ifndef BIND_HLSLI
#define BIND_HLSLI
#define ROOT "RootFlags(ALLOW_INPUT_ASSEMBLER_INPUT_LAYOUT), RootConstants(num32BitConstants=24, b0), CBV(b1), CBV(b2)," \
 "DescriptorTable(" \
 "SRV(t0, space=1, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE), SRV(t0, space=2, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE)," \
 "SRV(t0, space=3, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE), SRV(t0, space=4, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE)," \
 "SRV(t0, space=5, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE), SRV(t0, space=6, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE)," \
 "UAV(u0, space=1, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE), UAV(u0, space=2, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE)," \
 "UAV(u0, space=3, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE), UAV(u0, space=4, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE)," \
 "UAV(u0, space=5, numDescriptors=unbounded, offset=0, flags=DESCRIPTORS_VOLATILE|DATA_VOLATILE))," \
 "StaticSampler(s0, filter=FILTER_ANISOTROPIC, maxAnisotropy=8, mipLODBias=-0.8)," \
 "StaticSampler(s1, filter=FILTER_MIN_MAG_MIP_LINEAR, addressU=TEXTURE_ADDRESS_CLAMP, addressV=TEXTURE_ADDRESS_CLAMP, addressW=TEXTURE_ADDRESS_CLAMP)," \
 "StaticSampler(s2, filter=FILTER_MIN_MAG_MIP_POINT, addressU=TEXTURE_ADDRESS_CLAMP, addressV=TEXTURE_ADDRESS_CLAMP, addressW=TEXTURE_ADDRESS_CLAMP)," \
 "StaticSampler(s3, filter=FILTER_COMPARISON_MIN_MAG_LINEAR_MIP_POINT, comparisonFunc=COMPARISON_GREATER_EQUAL, addressU=TEXTURE_ADDRESS_BORDER, addressV=TEXTURE_ADDRESS_BORDER, addressW=TEXTURE_ADDRESS_BORDER, borderColor=STATIC_BORDER_COLOR_OPAQUE_BLACK)," \
 "StaticSampler(s4, filter=FILTER_MIN_MAG_MIP_LINEAR)," \
 "StaticSampler(s5, filter=FILTER_ANISOTROPIC, maxAnisotropy=4, addressU=TEXTURE_ADDRESS_CLAMP, addressV=TEXTURE_ADDRESS_CLAMP, addressW=TEXTURE_ADDRESS_CLAMP)," \
 "StaticSampler(s6, filter=FILTER_MINIMUM_MIN_MAG_LINEAR_MIP_POINT, addressU=TEXTURE_ADDRESS_CLAMP, addressV=TEXTURE_ADDRESS_CLAMP, addressW=TEXTURE_ADDRESS_CLAMP)"
Texture2D<float4> T2[] : register(t0, space1); Texture3D<float4> T3[] : register(t0, space2); TextureCube<float4> TC[] : register(t0, space3); Texture2DArray<float4> TA[] : register(t0, space4); ByteAddressBuffer BB[] : register(t0, space5); Texture2D<uint4> TU[] : register(t0, space6);
RWTexture2D<float4> W2[] : register(u0, space1); RWTexture3D<float4> W3[] : register(u0, space2); RWTexture2DArray<float4> WA[] : register(u0, space3); RWByteAddressBuffer WB[] : register(u0, space4); RWTexture2D<uint4> WU[] : register(u0, space5);
SamplerState sWrap : register(s0) /* 8x, for surfaces; .8 of a mip sharper, because 1224 lines are drawn for a screen of 2160 (log2 of the share) */; SamplerState sClamp : register(s1); SamplerState sPoint : register(s2); SamplerComparisonState sShadow : register(s3) /* 1 = lit; depth is reversed */; SamplerState sWrapSoft : register(s4) /* plain trilinear */; SamplerState sClampSharp : register(s5); SamplerState sMin : register(s6) /* smallest of four: farthest depth */;
#define NU(i) NonUniformResourceIndex(i)   // needed when the number differs between pixels or instances of one draw
#endif
